import express from 'express'
import cors from 'cors'
import dotenv from 'dotenv'
import jwt from 'jsonwebtoken'
import bcrypt from 'bcryptjs'
import multer from 'multer'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { v4 as uuidv4 } from 'uuid'

dotenv.config()
const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const app = express()
const PORT = process.env.PORT || 3000
const JWT_SECRET = process.env.JWT_SECRET || 'dev_secret_change_me'
const ADMIN_KEY = process.env.ADMIN_KEY || 'dev_admin_key'

app.use(cors())
app.use(express.json({ limit: '10mb' }))
app.use(express.urlencoded({ extended: true }))
app.use(express.static(__dirname))

// --- UPDATED SECTION ---
// Create one main directory for all persistent data. This will be our mounted disk.
// Use a relative path that works on both Windows and Linux
const persistentDir = path.join(__dirname, 'data-storage');

// Put both the data and uploads directories inside the main persistent directory
const dataDir = path.join(persistentDir, 'data');
const uploadsDir = path.join(persistentDir, 'uploads');

// Ensure these directories exist
if(!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
if(!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

const dbFile = path.join(dataDir, 'db.json');
// --- END OF UPDATED SECTION ---

const db = {
  users: new Map(), // email -> { id, email, name, passwordHash, createdAt, bio }
  documents: new Map(), // userId -> [ { id, name, type, category, mime, path, size, createdAt } ]
}

function loadDb(){
  try{
    if(!fs.existsSync(dbFile)) return
    const raw = fs.readFileSync(dbFile, 'utf-8')
    if(!raw) return
    const parsed = JSON.parse(raw)
    if(parsed.users && Array.isArray(parsed.users)){
      parsed.users.forEach(u=> db.users.set(u.email, u))
    }
    if(parsed.documents && typeof parsed.documents === 'object'){
      Object.entries(parsed.documents).forEach(([userId, list])=>{
        db.documents.set(userId, list)
      })
    }
  }catch(e){
    console.error('Failed to load db.json', e)
  }
}

let saveTimer = null
function saveDb(){
  clearTimeout(saveTimer)
  saveTimer = setTimeout(()=>{
    try{
      const json = JSON.stringify({
        users: Array.from(db.users.values()),
        documents: Object.fromEntries(Array.from(db.documents.entries()))
      }, null, 2)
      fs.writeFileSync(dbFile, json)
    }catch(e){ console.error('Failed to save db.json', e) }
  }, 100)
}

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    const userId = req.user.id
    const userDir = path.join(uploadsDir, userId)
    if(!fs.existsSync(userDir)) fs.mkdirSync(userDir, { recursive: true })
    cb(null, userDir)
  },
  filename: function (req, file, cb) {
    const unique = uuidv4()
    const ext = path.extname(file.originalname)
    cb(null, `${unique}${ext}`)
  }
})
const upload = multer({ storage })

function authMiddleware(req, res, next){
  const header = req.headers.authorization || ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : null
  if(!token) return res.status(401).json({ error: 'Unauthorized' })
  try {
    const payload = jwt.verify(token, JWT_SECRET)
    req.user = payload
    next()
  } catch(e){
    return res.status(401).json({ error: 'Invalid token' })
  }
}

function adminMiddleware(req, res, next){
  const key = req.headers['x-admin-key']
  if(key !== ADMIN_KEY) return res.status(401).json({ error: 'Admin unauthorized' })
  next()
}

// Auth endpoints
app.post('/api/auth/register', async (req, res)=>{
  const { email, password, name } = req.body
  if(!email || !password) return res.status(400).json({ error: 'Email and password required' })
  if(db.users.has(email)) return res.status(409).json({ error: 'User already exists' })
  const id = uuidv4()
  const passwordHash = await bcrypt.hash(password, 10)
  const user = { id, email, name: name || email.split('@')[0], passwordHash, createdAt: Date.now(), bio: {} }
  db.users.set(email, user)
  saveDb()
  const token = jwt.sign({ id: user.id, email: user.email, name: user.name }, JWT_SECRET, { expiresIn: '7d' })
  res.json({ token, user: { id: user.id, email: user.email, name: user.name } })
})

app.post('/api/auth/login', async (req, res)=>{
  const { email, password } = req.body
  const user = db.users.get(email)
  if(!user) return res.status(404).json({ error: 'User not found' })
  const ok = await bcrypt.compare(password, user.passwordHash)
  if(!ok) return res.status(401).json({ error: 'Invalid credentials' })
  const token = jwt.sign({ id: user.id, email: user.email, name: user.name }, JWT_SECRET, { expiresIn: '7d' })
  res.json({ token, user: { id: user.id, email: user.email, name: user.name } })
})

app.get('/api/auth/me', authMiddleware, (req, res)=>{
  const user = [...db.users.values()].find(u=> u.id === req.user.id)
  if(!user) return res.status(404).json({ error: 'User not found' })
  res.json({ user: { id: user.id, email: user.email, name: user.name }, bio: user.bio || {} })
})

// Bio endpoints
app.put('/api/bio', authMiddleware, (req, res)=>{
  const user = [...db.users.values()].find(u=> u.id === req.user.id)
  if(!user) return res.status(404).json({ error: 'User not found' })
  user.bio = req.body || {}
  saveDb()
  res.json({ ok: true })
})

// Documents endpoints
app.get('/api/documents', authMiddleware, (req, res)=>{
  const list = db.documents.get(req.user.id) || []
  res.json({ documents: list })
})

app.post('/api/documents', authMiddleware, upload.single('file'), (req, res)=>{
  const { category } = req.body // marksheet | personal | others
  if(!['marksheet','personal','others'].includes(category)) return res.status(400).json({ error: 'Invalid category' })
  const file = req.file
  const doc = {
    id: uuidv4(),
    name: file.originalname,
    type: file.mimetype.includes('pdf') ? 'pdf' : (file.mimetype.startsWith('image/') ? 'image' : 'file'),
    category,
    mime: file.mimetype,
    path: file.path,
    size: file.size,
    createdAt: Date.now()
  }
  const list = db.documents.get(req.user.id) || []
  list.push(doc)
  db.documents.set(req.user.id, list)
  saveDb()
  res.json({ document: doc })
})

app.put('/api/documents/:id', authMiddleware, (req, res)=>{
  const { id } = req.params
  const { name } = req.body
  const list = db.documents.get(req.user.id) || []
  const doc = list.find(d=> d.id === id)
  if(!doc) return res.status(404).json({ error: 'Not found' })
  if(name) doc.name = name
  saveDb()
  res.json({ document: doc })
})

app.delete('/api/documents/:id', authMiddleware, (req, res)=>{
  const { id } = req.params
  let list = db.documents.get(req.user.id) || []
  const idx = list.findIndex(d=> d.id === id)
  if(idx === -1) return res.status(404).json({ error: 'Not found' })
  const [removed] = list.splice(idx,1)
  db.documents.set(req.user.id, list)
  try { fs.unlinkSync(removed.path) } catch(e) {}
  saveDb()
  res.json({ ok: true })
})

app.get('/api/documents/:id/view', authMiddleware, (req, res)=>{
  const { id } = req.params
  const list = db.documents.get(req.user.id) || []
  const doc = list.find(d=> d.id === id)
  if(!doc) return res.status(404).json({ error: 'Not found' })
  if(!fs.existsSync(doc.path)) return res.status(404).json({ error: 'File not found' })
  // Set proper content type for images
  if(doc.mime) res.setHeader('Content-Type', doc.mime)
  // Use absolute path
  const filePath = path.isAbsolute(doc.path) ? doc.path : path.resolve(doc.path)
  res.sendFile(filePath)
})

app.get('/api/documents/:id/download', authMiddleware, (req, res)=>{
  const { id } = req.params
  const list = db.documents.get(req.user.id) || []
  const doc = list.find(d=> d.id === id)
  if(!doc) return res.status(404).json({ error: 'Not found' })
  res.download(doc.path, doc.name)
})

// Simple admin endpoints (protected via x-admin-key header)
app.get('/api/admin/users/count', adminMiddleware, (req, res)=>{
  res.json({ count: db.users.size })
})

app.get('/api/admin/users', adminMiddleware, (req, res)=>{
  const users = Array.from(db.users.values()).map(u=> ({ id: u.id, email: u.email, name: u.name, createdAt: u.createdAt }))
  res.json({ users })
})

app.get('/api/admin/users/:id/documents', adminMiddleware, (req, res)=>{
  const { id } = req.params
  const docs = db.documents.get(id) || []
  res.json({ documents: docs })
})

app.get('/api/admin/documents/summary', adminMiddleware, (req, res)=>{
  const byUser = []
  let totalDocuments = 0
  const byCategory = { marksheet: 0, personal: 0, others: 0 }
  for(const [userId, list] of db.documents.entries()){
    totalDocuments += list.length
    const user = Array.from(db.users.values()).find(u=> u.id === userId)
    byUser.push({ userId, email: user?.email, name: user?.name, count: list.length })
    list.forEach(d=> { if(byCategory[d.category] !== undefined) byCategory[d.category]++ })
  }
  res.json({ totalUsers: db.users.size, totalDocuments, byUser, byCategory })
})

loadDb()

app.listen(PORT, ()=>{
  console.log(`Server running on http://localhost:${PORT}`)
})

// Ensure DB is flushed on exit
function flushAndExit(code=0){
  try { saveDb() } catch(_) {}
  setTimeout(()=> process.exit(code), 150)
}
process.on('SIGINT', ()=> flushAndExit(0))
process.on('SIGTERM', ()=> flushAndExit(0))
process.on('beforeExit', ()=> { try { saveDb() } catch(_) {} })
