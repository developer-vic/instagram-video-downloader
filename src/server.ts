import cors from 'cors'
import express from 'express'
import type { Request, Response } from 'express'
import pino from 'pino'
import pinoHttp from 'pino-http'
import { z } from 'zod'
import { request as undiciRequest } from 'undici'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { access } from 'node:fs/promises'
import { constants as fsConstants } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const execFileAsync = promisify(execFile)
const PORT = Number(process.env.PORT || 4000)
const PYTHON_ENV = process.env.PYTHON || 'python3'
const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)

const logger = pino({ level: process.env.LOG_LEVEL || 'info' })
const app = express()

app.use(cors())
app.use(express.json({ limit: '1mb' }))
app.use(pinoHttp({ logger }))
app.use(express.static(join(__dirname, '../public')))

const ResolveBody = z.object({ url: z.string().url() })

async function commandExists(cmd: string): Promise<boolean> {
	try {
		await execFileAsync('which', [cmd])
		return true
	} catch {
		return false
	}
}

async function runYtDlpJson(instagramUrl: string): Promise<any> {
	// 1) Prefer native yt-dlp CLI if available on PATH
	if (await commandExists('yt-dlp')) {
		const { stdout } = await execFileAsync('yt-dlp', ['-J', instagramUrl], { maxBuffer: 20 * 1024 * 1024 })
		return JSON.parse(stdout)
	}

	// 2) Try a list of Python interpreters to run module yt_dlp
	const pythonCandidates = [
		PYTHON_ENV,
		'python3',
		'python',
		'/usr/bin/python3',
		'/opt/homebrew/bin/python3',
		'/opt/homebrew/opt/python@3.13/bin/python3.13',
		'/Applications/Xcode.app/Contents/Developer/usr/bin/python3',
	]

	let lastErr: any = null
	for (const py of pythonCandidates) {
		try {
			const { stdout } = await execFileAsync(py, ['-m', 'yt_dlp', '-J', instagramUrl], { maxBuffer: 20 * 1024 * 1024 })
			return JSON.parse(stdout)
		} catch (err) {
			lastErr = err
			continue
		}
	}
	throw lastErr || new Error('yt-dlp not available')
}

async function extractWithYtdlp(instagramUrl: string) {
	const info = await runYtDlpJson(instagramUrl)
	const formats = (Array.isArray(info.formats) ? info.formats : []) as any[]
	const withAudio = formats.filter(
		(f: any) => f.vcodec && f.vcodec !== 'none' && f.acodec && f.acodec !== 'none'
	)
	const progressive = withAudio.filter((f: any) => f.ext === 'mp4' || f.ext === 'webm')
	const sorted = (progressive.length ? progressive : withAudio).sort((a: any, b: any) => {
		const heightDiff = (b.height || 0) - (a.height || 0)
		if (heightDiff !== 0) return heightDiff
		return (b.tbr || 0) - (a.tbr || 0)
	})
	let best: any | null = sorted[0] || null
	if (!best) {
		const fallback = formats.find((f: any) => f.vcodec && f.vcodec !== 'none')
		if (fallback) best = fallback
	}
	const directUrl = typeof info.url === 'string' && info.url.startsWith('http') ? info.url : best?.url
	if (!directUrl) return null

	return {
		video_url: directUrl,
		title: info.title || '',
		duration: info.duration || 0,
		uploader: info.uploader || '',
		width: best?.width || info.width || 0,
		height: best?.height || info.height || 0,
		thumbnail: info.thumbnail || '',
		like_count: info.like_count || 0,
		view_count: info.view_count || 0,
	}
}

app.get('/health', (_req, res) => {
	res.json({ status: 'ok' })
})

app.post('/resolve', async (req: Request, res: Response) => {
	const parsed = ResolveBody.safeParse(req.body)
	if (!parsed.success) {
		return res.status(400).json({ error: 'Invalid body', details: parsed.error.flatten() })
	}
	const { url } = parsed.data
	try {
		const info = await extractWithYtdlp(url)
		if (!info) return res.status(404).json({ error: 'Could not extract video URL' })
		return res.json({ source_url: url.split('?')[0] + (url.endsWith('/') ? '' : '/'), ...info })
	} catch (err: any) {
		return res.status(500).json({ error: 'Resolver error', message: String(err?.message || err) })
	}
})

app.post('/download', async (req: Request, res: Response) => {
	const parsed = ResolveBody.safeParse(req.body)
	if (!parsed.success) {
		return res.status(400).json({ error: 'Invalid body', details: parsed.error.flatten() })
	}
	const { url } = parsed.data
	try {
		const info = await extractWithYtdlp(url)
		if (!info?.video_url) return res.status(404).json({ error: 'Could not extract video URL' })

		const upstream = await undiciRequest(info.video_url, {
			headers: {
				'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
				'Accept': '*/*'
			}
		})
		if (upstream.statusCode >= 400) {
			return res.status(502).json({ error: 'Upstream error', status: upstream.statusCode })
		}

		res.setHeader('Content-Type', 'video/mp4')
		res.setHeader('Content-Disposition', `attachment; filename="video.mp4"`)
		if (upstream.headers['content-length']) res.setHeader('Content-Length', String(upstream.headers['content-length']))

		upstream.body.pipe(res)
	} catch (err: any) {
		return res.status(500).json({ error: 'Download error', message: String(err?.message || err) })
	}
})

app.get('/download-direct', async (req: Request, res: Response) => {
	const url = typeof req.query.url === 'string' ? req.query.url : ''
	if (!url) return res.status(400).json({ error: 'Missing url query parameter' })
	try {
		const info = await extractWithYtdlp(url)
		const downloadUrl = info?.video_url
		if (!downloadUrl) return res.status(404).json({ error: 'Could not extract video URL' })

		const upstream = await undiciRequest(downloadUrl, {
			headers: {
				'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
				'Accept': '*/*'
			}
		})
		if (upstream.statusCode >= 400) {
			return res.status(502).json({ error: 'Upstream error', status: upstream.statusCode })
		}

		res.setHeader('Content-Type', 'video/mp4')
		res.setHeader('Content-Disposition', `attachment; filename="video.mp4"`)
		if (upstream.headers['content-length']) res.setHeader('Content-Length', String(upstream.headers['content-length']))

		upstream.body.pipe(res)
	} catch (err: any) {
		return res.status(500).json({ error: 'Download error', message: String(err?.message || err) })
	}
})

app.get('/proxy', async (req: Request, res: Response) => {
	const url = req.query.url
	if (!url || typeof url !== 'string') return res.status(400).json({ error: 'Missing url' })
	try {
		const upstream = await undiciRequest(url, {
			headers: {
				'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
				'Accept': '*/*'
			}
		})
		if (upstream.statusCode >= 400) {
			return res.status(502).json({ error: 'Upstream error', status: upstream.statusCode })
		}
		res.setHeader('Content-Type', 'video/mp4')
		upstream.body.pipe(res)
	} catch (err: any) {
		return res.status(500).json({ error: 'Proxy error', message: String(err?.message || err) })
	}
})

app.listen(PORT, () => {
	logger.info(`TS API listening on http://127.0.0.1:${PORT}`)
	logger.info(`POST /resolve, POST /download, GET /proxy`)
})
