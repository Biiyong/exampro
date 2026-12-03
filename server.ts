import express, { Request, Response, NextFunction } from 'express';
import cookieParser from 'cookie-parser';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import path from 'path';
import crypto from 'crypto';
import fs from 'fs';
import { db } from './server/db.ts';
import { UserRole, Question, ExamQuestionSnapshot } from './server/types.ts';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;
const isProd = process.env.NODE_ENV === 'production';

function resolveStableJwtSecrets(): { accessSecret: string; refreshSecret: string } {
  const envAccess = process.env.JWT_SECRET?.trim();
  const envRefresh = process.env.JWT_REFRESH_SECRET?.trim();
  if (envAccess && envRefresh) {
    return { accessSecret: envAccess, refreshSecret: envRefresh };
  }

  const seed =
    envAccess ||
    envRefresh ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.DATABASE_URL?.trim();

  if (seed) {
    return {
      accessSecret:
        envAccess ||
        crypto.createHash('sha256').update(`cbt46:jwt:access:${seed}`).digest('hex'),
      refreshSecret:
        envRefresh ||
        crypto.createHash('sha256').update(`cbt46:jwt:refresh:${seed}`).digest('hex'),
    };
  }

  const secretFile = process.env.VERCEL
    ? path.join('/tmp', 'cbt46-jwt-secrets.json')
    : path.resolve(process.cwd(), 'data', '.jwt-secrets.json');
  try {
    if (fs.existsSync(secretFile)) {
      const parsed = JSON.parse(fs.readFileSync(secretFile, 'utf-8'));
      if (parsed?.accessSecret && parsed?.refreshSecret) {
        return { accessSecret: parsed.accessSecret, refreshSecret: parsed.refreshSecret };
      }
    }
    const generated = {
      accessSecret: crypto.randomBytes(32).toString('hex'),
      refreshSecret: crypto.randomBytes(32).toString('hex'),
    };
    fs.mkdirSync(path.dirname(secretFile), { recursive: true });
    fs.writeFileSync(secretFile, JSON.stringify(generated), 'utf-8');
    return generated;
  } catch {
    return {
      accessSecret: crypto.randomBytes(32).toString('hex'),
      refreshSecret: crypto.randomBytes(32).toString('hex'),
    };
  }
}

const { accessSecret: JWT_SECRET, refreshSecret: JWT_REFRESH_SECRET } = resolveStableJwtSecrets();
const ACCESS_TOKEN_EXPIRY = (process.env.JWT_ACCESS_EXPIRES_IN?.trim() || '12h') as jwt.SignOptions['expiresIn'];
const REFRESH_TOKEN_EXPIRY_DAYS = 7;

app.use(express.json({ limit: '5mb' }));
app.use(cookieParser());

// Security Hardening & Headers
app.use((req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

  // Prevent browser caching on sensitive CBT and examination endpoints
  if (req.path.startsWith('/api/')) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
  }

  // CORS for local or client applications
  const origin = req.headers.origin;
  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization');
  }

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  next();
});

// Rate limiting map for login attempts: key is IP or username
interface RateLimitRecord {
  attempts: number;
  lockedUntil?: number;
}
const loginRateLimitMap = new Map<string, RateLimitRecord>();

function checkRateLimit(key: string): { allowed: boolean; waitSeconds?: number } {
  const now = Date.now();
  const record = loginRateLimitMap.get(key);
  if (!record) return { allowed: true };

  if (record.lockedUntil && record.lockedUntil > now) {
    const waitSeconds = Math.ceil((record.lockedUntil - now) / 1000);
    return { allowed: false, waitSeconds };
  }

  // If lockout expired, reset
  if (record.lockedUntil && record.lockedUntil <= now) {
    loginRateLimitMap.delete(key);
    return { allowed: true };
  }

  return { allowed: true };
}

function recordFailedAttempt(key: string) {
  const now = Date.now();
  const record = loginRateLimitMap.get(key) || { attempts: 0 };
  record.attempts += 1;
  if (record.attempts >= 5) {
    // Lock for 3 minutes after 5 consecutive failures
    record.lockedUntil = now + 3 * 60 * 1000;
  }
  loginRateLimitMap.set(key, record);
}

function clearRateLimit(key: string) {
  loginRateLimitMap.delete(key);
}

// Request extension for authenticated user
export interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    username: string;
    email: string;
    fullName: string;
    role: UserRole;
    activeScheduleId?: string;
  };
}

// Token helper functions
function generateAccessToken(payload: { id: string; username: string; email: string; fullName?: string; role: UserRole }): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: ACCESS_TOKEN_EXPIRY });
}

function generateRefreshToken(payload: { id: string }): string {
  return jwt.sign(payload, JWT_REFRESH_SECRET, { expiresIn: `${REFRESH_TOKEN_EXPIRY_DAYS}d` });
}

function setRefreshCookie(res: Response, refreshToken: string) {
  res.cookie('exampro_refresh_token', refreshToken, {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    maxAge: REFRESH_TOKEN_EXPIRY_DAYS * 24 * 60 * 60 * 1000,
    path: '/',
  });
}

// Auth Middleware
function authenticateToken(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.split(' ')[1] : null;

  if (!token) {
    return res.status(401).json({ success: false, message: 'Akses ditolak: Token autentikasi tidak ditemukan' });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET) as { id: string; username: string; email: string; role: UserRole };
    
    // Check if user still exists and is active
    const user = db.findUserById(decoded.id);
    if (!user || user.status !== 'active') {
      return res.status(401).json({ success: false, message: 'Sesi tidak valid atau akun dinonaktifkan' });
    }

    req.user = {
      id: user.id,
      username: user.username,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
    };
    next();
  } catch (err: any) {
    return res.status(401).json({ success: false, message: 'Token kedaluwarsa atau tidak valid', expired: err.name === 'TokenExpiredError' });
  }
}

// RBAC Middleware
function requireRole(...roles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Autentikasi diperlukan' });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `Akses ditolak: Role '${req.user.role}' tidak memiliki izin untuk tindakan ini. Memerlukan role: [${roles.join(', ')}]`,
      });
    }
    next();
  };
}

// Helper to get client IP
function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string') {
    return forwarded.split(',')[0].trim();
  }
  return req.socket.remoteAddress || '127.0.0.1';
}

// ==========================================
// REST API ROUTES
// ==========================================

// 0. GET /api/health
app.get('/api/health', (req: Request, res: Response) => {
  return res.json({
    status: 'healthy',
    system: 'CBT 46 - Computer Based Test (SMK Negeri 46 Jakarta)',
    version: '5.0.0',
    timestamp: new Date().toISOString(),
  });
});

// Lazy database readiness middleware for all remaining /api/* endpoints
app.use('/api', async (req: Request, res: Response, next: NextFunction) => {
  if (req.path === '/health') return next();
  try {
    await db.ensureReady();
    if (process.env.VERCEL && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
      const origJson = res.json.bind(res);
      let flushed = false;
      res.json = ((body?: any) => {
        if (flushed) return origJson(body);
        flushed = true;
        db.flush()
          .then(() => origJson(body))
          .catch((err) => {
            console.error('[Vercel] Flush error:', err);
            if (res.statusCode >= 400) {
              return origJson(body);
            }
            return res.status(500).json({
              success: false,
              message: 'Gagal menyimpan perubahan ke database Supabase. Silakan coba lagi.',
            });
          });
        return res;
      }) as any;
    }
    return next();
  } catch (err) {
    console.error('Database initialization error:', err);
    return res.status(503).json({
      success: false,
      message: 'Layanan database belum siap. Periksa konfigurasi database Supabase pada server.',
    });
  }
});

// 0b. GET /api/auth/setup-status (Cek apakah sistem belum memiliki Administrator pertama)
app.get('/api/auth/setup-status', (_req: Request, res: Response) => {
  return res.json({
    success: true,
    needsInitialSetup: !db.hasAnyAdmin(),
  });
});

// 0c. POST /api/auth/initial-setup (Membuat akun Administrator pertama; terkunci permanen setelah ada Admin)
app.post('/api/auth/initial-setup', (req: Request, res: Response) => {
  const clientIp = getClientIp(req);
  const userAgent = req.headers['user-agent'] || 'Unknown';
  const { fullName, username, email, password, confirmPassword } = req.body || {};

  if (db.hasAnyAdmin()) {
    return res.status(403).json({
      success: false,
      message: 'Setup awal sudah selesai dan tidak dapat dibuka kembali. Silakan login menggunakan akun Administrator.',
    });
  }

  if (!fullName || !username || !email || !password) {
    return res.status(400).json({
      success: false,
      message: 'Nama lengkap, username, email, dan kata sandi wajib diisi',
    });
  }

  if (confirmPassword !== undefined && password !== confirmPassword) {
    return res.status(400).json({
      success: false,
      message: 'Konfirmasi kata sandi tidak cocok',
    });
  }

  try {
    const createdAdmin = db.createInitialAdmin({
      fullName: String(fullName),
      username: String(username),
      email: String(email),
      passwordPlain: String(password),
    });

    db.addAuditLog({
      userId: createdAdmin.id,
      username: createdAdmin.username,
      action: 'INITIAL_ADMIN_SETUP',
      resource: 'AUTH',
      resourceId: createdAdmin.id,
      details: `Setup Administrator pertama selesai untuk ${createdAdmin.fullName} (${createdAdmin.username})`,
      ipAddress: clientIp,
      userAgent,
    });

    return res.status(201).json({
      success: true,
      message: 'Akun Administrator pertama berhasil dibuat. Silakan login menggunakan akun tersebut.',
      user: createdAdmin,
    });
  } catch (err: any) {
    const code = err.statusCode || 400;
    return res.status(code).json({
      success: false,
      message: err.message || 'Gagal menyelesaikan setup Administrator pertama',
    });
  }
});

// 1. POST /api/auth/login (Mendukung Username, Email, atau NIS Siswa)
app.post('/api/auth/login', async (req: Request, res: Response) => {
  const { identifier, password } = req.body || {};
  const clientIp = getClientIp(req);
  const userAgent = req.headers['user-agent'] || 'Unknown';

  if (!identifier || !password) {
    return res.status(400).json({ success: false, message: 'Username/NIS/Email dan kata sandi wajib diisi' });
  }

  const rateKey = `${clientIp}_${String(identifier).trim().toLowerCase()}`;
  const rateLimit = checkRateLimit(rateKey);
  if (!rateLimit.allowed) {
    db.addAuditLog({
      userId: null,
      username: String(identifier),
      action: 'LOGIN_RATE_LIMITED',
      resource: 'AUTH',
      details: `Percobaan login diblokir sementara karena terlalu banyak kegagalan. Coba lagi dalam ${rateLimit.waitSeconds} detik.`,
      ipAddress: clientIp,
      userAgent,
    });
    return res.status(429).json({
      success: false,
      message: `Terlalu banyak percobaan login gagal. Harap tunggu ${rateLimit.waitSeconds} detik sebelum mencoba kembali.`,
      locked: true,
      waitSeconds: rateLimit.waitSeconds,
    });
  }

  const user = db.findUserByLoginIdentifier(String(identifier));

  // Security: Generic error message to prevent username enumeration
  if (!user) {
    recordFailedAttempt(rateKey);
    db.addAuditLog({
      userId: null,
      username: String(identifier),
      action: 'LOGIN_FAILED',
      resource: 'AUTH',
      details: `Percobaan login gagal untuk identitas tidak terdaftar: ${identifier}`,
      ipAddress: clientIp,
      userAgent,
    });
    return res.status(401).json({ success: false, message: 'Identitas atau kata sandi salah' });
  }

  // Account status check
  if (user.status !== 'active') {
    db.addAuditLog({
      userId: user.id,
      username: user.username,
      action: 'LOGIN_BLOCKED_INACTIVE',
      resource: 'AUTH',
      details: `Percobaan login pada akun nonaktif: ${user.username}`,
      ipAddress: clientIp,
      userAgent,
    });
    return res.status(403).json({
      success: false,
      message: 'Akun Anda telah dinonaktifkan oleh Administrator. Hubungi pihak sekolah SMK Negeri 46 Jakarta untuk aktivasi.',
    });
  }

  // Password check via bcrypt (plus optional student exam-password verification landing on Dashboard)
  let isMatch = bcrypt.compareSync(String(password), user.passwordHash);
  if (!isMatch && user.role === 'student' && user.schoolId) {
    try {
      db.authenticateStudentForExam(user.schoolId, String(password));
      isMatch = true;
    } catch {
      isMatch = false;
    }
  }

  if (!isMatch) {
    recordFailedAttempt(rateKey);
    db.addAuditLog({
      userId: user.id,
      username: user.username,
      action: 'LOGIN_FAILED',
      resource: 'AUTH',
      details: `Password tidak cocok untuk akun: ${user.username}`,
      ipAddress: clientIp,
      userAgent,
    });
    return res.status(401).json({ success: false, message: 'Identitas atau kata sandi salah' });
  }

  // Success: Clear rate limit
  clearRateLimit(rateKey);

  // Generate tokens (NO auto-start exam)
  const payload = {
    id: user.id,
    username: user.username,
    email: user.email,
    role: user.role,
  };
  const accessToken = generateAccessToken(payload);
  const refreshToken = generateRefreshToken({ id: user.id });

  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_EXPIRY_DAYS * 24 * 60 * 60 * 1000).toISOString();
  db.saveRefreshToken({
    userId: user.id,
    token: refreshToken,
    expiresAt,
    userAgent,
    ipAddress: clientIp,
  });

  db.recordLoginSuccess(user.id);
  db.addAuditLog({
    userId: user.id,
    username: user.username,
    action: 'LOGIN_SUCCESS',
    resource: 'AUTH',
    details: `Login berhasil sebagai ${user.role.toUpperCase()} (${user.fullName})`,
    ipAddress: clientIp,
    userAgent,
  });

  setRefreshCookie(res, refreshToken);

  return res.json({
    success: true,
    message: 'Login berhasil',
    accessToken,
    refreshToken,
    user: db.sanitizeUser(user),
  });
});

// 1b. POST /api/auth/student-exam-login (Siswa login via NIS + Password Ujian/Akun -> selalu masuk ke Dashboard Siswa)
app.post('/api/auth/student-exam-login', (req: Request, res: Response) => {
  const { nis, examPassword } = req.body || {};
  const clientIp = getClientIp(req);
  const userAgent = req.headers['user-agent'] || 'Unknown';

  if (!nis || !examPassword) {
    return res.status(400).json({ success: false, message: 'Nomor Ujian / NIS dan Password wajib diisi' });
  }

  const rateKey = `${clientIp}_nis_${String(nis).trim().toLowerCase()}`;
  const rateLimit = checkRateLimit(rateKey);
  if (!rateLimit.allowed) {
    return res.status(429).json({
      success: false,
      message: `Terlalu banyak percobaan login gagal. Coba lagi dalam ${rateLimit.waitSeconds} detik.`,
      locked: true,
      waitSeconds: rateLimit.waitSeconds,
    });
  }

  try {
    let authenticatedUser = db.findStudentByNis(String(nis));
    let matchedScheduleId: string | undefined = undefined;

    if (authenticatedUser && authenticatedUser.status === 'active' && bcrypt.compareSync(String(examPassword), authenticatedUser.passwordHash)) {
      // Matched student's personal account password
    } else {
      const result = db.authenticateStudentForExam(String(nis), String(examPassword));
      authenticatedUser = result.user;
      matchedScheduleId = result.matchedScheduleId;
    }

    clearRateLimit(rateKey);

    const payload = {
      id: authenticatedUser.id,
      username: authenticatedUser.username,
      email: authenticatedUser.email,
      role: authenticatedUser.role,
    };
    const accessToken = generateAccessToken(payload);
    const refreshToken = generateRefreshToken({ id: authenticatedUser.id });

    const expiresAt = new Date(Date.now() + REFRESH_TOKEN_EXPIRY_DAYS * 24 * 60 * 60 * 1000).toISOString();
    db.saveRefreshToken({
      userId: authenticatedUser.id,
      token: refreshToken,
      expiresAt,
      userAgent,
      ipAddress: clientIp,
    });

    db.recordLoginSuccess(authenticatedUser.id);
    db.addAuditLog({
      userId: authenticatedUser.id,
      username: authenticatedUser.username,
      action: 'STUDENT_DASHBOARD_LOGIN',
      resource: 'AUTH',
      resourceId: matchedScheduleId,
      details: `Siswa ${authenticatedUser.fullName} (NIS: ${authenticatedUser.schoolId}) masuk ke Dashboard Siswa CBT 46`,
      ipAddress: clientIp,
      userAgent,
    });

    setRefreshCookie(res, refreshToken);

    return res.json({
      success: true,
      message: 'Login berhasil. Selamat datang di Dashboard Siswa CBT 46.',
      accessToken,
      refreshToken,
      user: db.sanitizeUser(authenticatedUser),
    });
  } catch (err: any) {
    const statusCode = err.statusCode || 401;
    if (statusCode === 401) {
      recordFailedAttempt(rateKey);
    }
    return res.status(statusCode).json({
      success: false,
      message: err.message || 'Nomor Ujian / NIS atau Password salah',
    });
  }
});

// 2. POST /api/auth/refresh
app.post('/api/auth/refresh', async (req: Request, res: Response) => {
  const refreshToken = req.cookies?.exampro_refresh_token || req.body?.refreshToken;

  if (!refreshToken) {
    return res.status(401).json({ success: false, message: 'Refresh token tidak ditemukan' });
  }

  try {
    let record = db.findRefreshToken(refreshToken);
    if (!record && db.isUsingSupabase()) {
      await db.forceRefreshFromSupabase();
      record = db.findRefreshToken(refreshToken);
    }
    if (!record || record.revoked) {
      return res.status(401).json({ success: false, message: 'Refresh token telah dicabut atau tidak valid' });
    }

    if (new Date(record.expiresAt).getTime() < Date.now()) {
      db.revokeRefreshToken(refreshToken);
      return res.status(401).json({ success: false, message: 'Refresh token telah kedaluwarsa' });
    }

    const decoded = jwt.verify(refreshToken, JWT_REFRESH_SECRET) as { id: string };
    const user = db.findUserById(decoded.id);

    if (!user || user.status !== 'active') {
      return res.status(401).json({ success: false, message: 'Pengguna tidak ditemukan atau dinonaktifkan' });
    }

    const newAccessToken = generateAccessToken({
      id: user.id,
      username: user.username,
      email: user.email,
      role: user.role,
    });

    setRefreshCookie(res, refreshToken);

    return res.json({
      success: true,
      accessToken: newAccessToken,
      refreshToken,
      user: db.sanitizeUser(user),
    });
  } catch (err) {
    return res.status(401).json({ success: false, message: 'Refresh token tidak valid' });
  }
});

// 3. POST /api/auth/logout
app.post('/api/auth/logout', authenticateToken, (req: AuthenticatedRequest, res: Response) => {
  const refreshToken = req.cookies?.exampro_refresh_token || req.body?.refreshToken;
  const clientIp = getClientIp(req);

  if (refreshToken) {
    db.revokeRefreshToken(refreshToken);
  }
  if (req.user) {
    db.addAuditLog({
      userId: req.user.id,
      username: req.user.username,
      action: 'LOGOUT',
      resource: 'AUTH',
      details: `Logout dari sistem`,
      ipAddress: clientIp,
      userAgent: req.headers['user-agent'] || 'Unknown',
    });
  }

  res.clearCookie('exampro_refresh_token', { path: '/' });
  res.clearCookie('exampro_access_token', { path: '/' });

  return res.json({ success: true, message: 'Logout berhasil' });
});

// 4. GET /api/auth/me (Selalu mengembalikan profil pengguna tanpa auto-masuk ujian)
app.get('/api/auth/me', authenticateToken, (req: AuthenticatedRequest, res: Response) => {
  const user = db.findUserById(req.user!.id);
  if (!user) {
    return res.status(404).json({ success: false, message: 'Pengguna tidak ditemukan' });
  }
  return res.json({ success: true, user: db.sanitizeUser(user) });
});

// 5. GET /api/users (Admin only, paginated, search, filter)
app.get('/api/users', authenticateToken, requireRole('admin'), (req: AuthenticatedRequest, res: Response) => {
  const { search, role, status, className, major, page, limit } = req.query;

  const result = db.getUsers({
    search: search ? String(search) : undefined,
    role: role ? String(role) : undefined,
    status: status ? String(status) : undefined,
    className: className ? String(className) : undefined,
    major: major ? String(major) : undefined,
    page: page ? parseInt(String(page), 10) : 1,
    limit: limit ? parseInt(String(limit), 10) : 10,
  });

  return res.json({
    success: true,
    ...result,
  });
});

// 5b. POST /api/users/import (Admin only: batch CSV/JSON import)
app.post('/api/users/import', authenticateToken, requireRole('admin'), (req: AuthenticatedRequest, res: Response) => {
  const { rows } = req.body || {};
  const clientIp = getClientIp(req);

  if (!Array.isArray(rows) || rows.length === 0) {
    return res.status(400).json({ success: false, message: 'Data impor pengguna tidak boleh kosong' });
  }
  if (rows.length > 1000) {
    return res.status(400).json({ success: false, message: 'Maksimal 1000 baris per impor' });
  }

  const outcome = db.importUsersBatch(rows);

  db.addAuditLog({
    userId: req.user!.id,
    username: req.user!.username,
    action: 'IMPORT_USERS',
    resource: 'USERS',
    details: `Impor massal pengguna: ${outcome.createdCount} berhasil, ${outcome.skippedCount} dilewati`,
    ipAddress: clientIp,
    userAgent: req.headers['user-agent'] || 'Unknown',
  });

  return res.json({
    success: true,
    message: `Impor selesai: ${outcome.createdCount} akun ditambahkan, ${outcome.skippedCount} dilewati`,
    ...outcome,
  });
});

// 5c. GET /api/users/export (Admin only: export CSV)
app.get('/api/users/export', authenticateToken, requireRole('admin'), (req: AuthenticatedRequest, res: Response) => {
  const { role, className } = req.query;
  const csvContent = db.exportUsersCsv({
    role: role ? String(role) : undefined,
    className: className ? String(className) : undefined,
  });

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="pengguna-cbt46-${Date.now()}.csv"`);
  return res.send(csvContent);
});

// 6. POST /api/users (Admin only: create user)
app.post('/api/users', authenticateToken, requireRole('admin'), (req: AuthenticatedRequest, res: Response) => {
  const { username, email, fullName, role, status, schoolId, className, password } = req.body;
  const clientIp = getClientIp(req);

  // Validation
  if (!username || !email || !fullName || !role || !password) {
    return res.status(400).json({ success: false, message: 'Semua field wajib diisi (username, email, nama lengkap, role, password)' });
  }

  const validRoles: UserRole[] = ['admin', 'teacher', 'student'];
  if (!validRoles.includes(role)) {
    return res.status(400).json({ success: false, message: 'Role harus berupa: admin, teacher, atau student' });
  }

  if (password.length < 6) {
    return res.status(400).json({ success: false, message: 'Password minimal 6 karakter' });
  }

  try {
    const newUser = db.createUser({
      username,
      email,
      fullName,
      role,
      status: status === 'inactive' ? 'inactive' : 'active',
      schoolId,
      className,
      passwordPlain: password,
    });

    db.addAuditLog({
      userId: req.user!.id,
      username: req.user!.username,
      action: 'CREATE_USER',
      resource: 'USERS',
      resourceId: newUser.id,
      details: `Membuat pengguna baru: ${newUser.username} (${newUser.fullName}) sebagai ${newUser.role.toUpperCase()}`,
      ipAddress: clientIp,
      userAgent: req.headers['user-agent'] || 'Unknown',
    });

    return res.status(201).json({
      success: true,
      message: 'Akun pengguna berhasil dibuat',
      user: newUser,
    });
  } catch (err: any) {
    return res.status(400).json({ success: false, message: err.message || 'Gagal membuat pengguna' });
  }
});

// 7. GET /api/users/:id (Admin only)
app.get('/api/users/:id', authenticateToken, requireRole('admin'), (req: AuthenticatedRequest, res: Response) => {
  const user = db.findUserById(req.params.id);
  if (!user) {
    return res.status(404).json({ success: false, message: 'Pengguna tidak ditemukan' });
  }
  return res.json({ success: true, user: db.sanitizeUser(user) });
});

// 8. PUT /api/users/:id (Admin only: update user)
app.put('/api/users/:id', authenticateToken, requireRole('admin'), (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  const { fullName, email, role, schoolId, className, status } = req.body;
  const clientIp = getClientIp(req);

  try {
    const oldUser = db.findUserById(id);
    if (!oldUser) {
      return res.status(404).json({ success: false, message: 'Pengguna tidak ditemukan' });
    }

    const updatedUser = db.updateUser(id, {
      fullName,
      email,
      role,
      schoolId,
      className,
      status,
    });

    db.addAuditLog({
      userId: req.user!.id,
      username: req.user!.username,
      action: 'UPDATE_USER',
      resource: 'USERS',
      resourceId: updatedUser.id,
      details: `Memperbarui data pengguna ${updatedUser.username} (Role: ${updatedUser.role}, Status: ${updatedUser.status})`,
      ipAddress: clientIp,
      userAgent: req.headers['user-agent'] || 'Unknown',
    });

    return res.json({
      success: true,
      message: 'Data pengguna berhasil diperbarui',
      user: updatedUser,
    });
  } catch (err: any) {
    return res.status(400).json({ success: false, message: err.message || 'Gagal memperbarui pengguna' });
  }
});

// 9. PATCH /api/users/:id/status (Admin only: toggle active/inactive)
app.patch('/api/users/:id/status', authenticateToken, requireRole('admin'), (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  const { status } = req.body;
  const clientIp = getClientIp(req);

  if (status !== 'active' && status !== 'inactive') {
    return res.status(400).json({ success: false, message: 'Status harus bernilai active atau inactive' });
  }

  try {
    const updatedUser = db.updateUserStatus(id, status);

    db.addAuditLog({
      userId: req.user!.id,
      username: req.user!.username,
      action: status === 'active' ? 'ACTIVATE_USER' : 'DEACTIVATE_USER',
      resource: 'USERS',
      resourceId: updatedUser.id,
      details: `Mengubah status pengguna ${updatedUser.username} menjadi ${status.toUpperCase()}`,
      ipAddress: clientIp,
      userAgent: req.headers['user-agent'] || 'Unknown',
    });

    return res.json({
      success: true,
      message: `Status pengguna berhasil diubah menjadi ${status === 'active' ? 'Aktif' : 'Nonaktif'}`,
      user: updatedUser,
    });
  } catch (err: any) {
    return res.status(400).json({ success: false, message: err.message || 'Gagal mengubah status pengguna' });
  }
});

// 10. POST /api/users/:id/reset-password (Admin only)
app.post('/api/users/:id/reset-password', authenticateToken, requireRole('admin'), (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  const { newPassword } = req.body;
  const clientIp = getClientIp(req);

  if (!newPassword || newPassword.length < 6) {
    return res.status(400).json({ success: false, message: 'Password baru minimal 6 karakter' });
  }

  try {
    const user = db.findUserById(id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'Pengguna tidak ditemukan' });
    }

    db.resetPassword(id, newPassword);

    db.addAuditLog({
      userId: req.user!.id,
      username: req.user!.username,
      action: 'RESET_PASSWORD',
      resource: 'USERS',
      resourceId: user.id,
      details: `Mereset password untuk akun: ${user.username}`,
      ipAddress: clientIp,
      userAgent: req.headers['user-agent'] || 'Unknown',
    });

    return res.json({
      success: true,
      message: `Password pengguna ${user.username} berhasil direset`,
    });
  } catch (err: any) {
    return res.status(400).json({ success: false, message: err.message || 'Gagal mereset password' });
  }
});

// 11. DELETE /api/users/:id (Admin only: soft delete with safeguard)
app.delete('/api/users/:id', authenticateToken, requireRole('admin'), (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  const clientIp = getClientIp(req);

  try {
    const user = db.findUserById(id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'Pengguna tidak ditemukan' });
    }

    const result = db.softDeleteUser(id, req.user!.id);

    db.addAuditLog({
      userId: req.user!.id,
      username: req.user!.username,
      action: 'DELETE_USER',
      resource: 'USERS',
      resourceId: id,
      details: `Menghapus akun ${user.username} (Soft delete, memiliki riwayat ujian: ${result.hadExamRecords ? 'Ya' : 'Tidak'})`,
      ipAddress: clientIp,
      userAgent: req.headers['user-agent'] || 'Unknown',
    });

    return res.json({
      success: true,
      message: `Pengguna ${user.username} berhasil dihapus (Integritas riwayat data tetap dipertahankan)`,
      hadExamRecords: result.hadExamRecords,
    });
  } catch (err: any) {
    return res.status(400).json({ success: false, message: err.message || 'Gagal menghapus pengguna' });
  }
});

// 12. GET /api/audit-logs (Admin only)
app.get('/api/audit-logs', authenticateToken, requireRole('admin'), (req: AuthenticatedRequest, res: Response) => {
  const limit = req.query.limit ? parseInt(String(req.query.limit), 10) : 100;
  const logs = db.getAuditLogs(limit);
  return res.json({ success: true, logs });
});

// 13. GET /api/stats (Admin and Teacher)
app.get('/api/stats', authenticateToken, requireRole('admin', 'teacher'), (req: AuthenticatedRequest, res: Response) => {
  const stats = db.getStats({ id: req.user!.id, role: req.user!.role });
  return res.json({ success: true, stats });
});

// 13b. CLASSES MANAGEMENT ROUTES
app.get('/api/classes', authenticateToken, requireRole('admin', 'teacher'), (req: AuthenticatedRequest, res: Response) => {
  const classes = db.getClasses();
  return res.json({ success: true, classes });
});

app.post('/api/classes', authenticateToken, requireRole('admin'), (req: AuthenticatedRequest, res: Response) => {
  const { name, gradeLevel, major, homeroomTeacher } = req.body;
  const clientIp = getClientIp(req);

  try {
    const schoolClass = db.createClass({ name, gradeLevel, major, homeroomTeacher });
    db.addAuditLog({
      userId: req.user!.id,
      username: req.user!.username,
      action: 'CREATE_CLASS',
      resource: 'CLASSES',
      resourceId: schoolClass.id,
      details: `Menambahkan kelas baru: ${schoolClass.name} (${schoolClass.major})`,
      ipAddress: clientIp,
      userAgent: req.headers['user-agent'] || 'Unknown',
    });
    return res.status(201).json({ success: true, message: 'Kelas berhasil ditambahkan', schoolClass });
  } catch (err: any) {
    return res.status(400).json({ success: false, message: err.message || 'Gagal menambahkan kelas' });
  }
});

app.put('/api/classes/:id', authenticateToken, requireRole('admin'), (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  const { name, gradeLevel, major, homeroomTeacher } = req.body;
  const clientIp = getClientIp(req);

  try {
    const schoolClass = db.updateClass(id, { name, gradeLevel, major, homeroomTeacher });
    db.addAuditLog({
      userId: req.user!.id,
      username: req.user!.username,
      action: 'UPDATE_CLASS',
      resource: 'CLASSES',
      resourceId: id,
      details: `Memperbarui data kelas: ${schoolClass.name}`,
      ipAddress: clientIp,
      userAgent: req.headers['user-agent'] || 'Unknown',
    });
    return res.json({ success: true, message: 'Data kelas berhasil diperbarui', schoolClass });
  } catch (err: any) {
    return res.status(400).json({ success: false, message: err.message || 'Gagal memperbarui kelas' });
  }
});

app.delete('/api/classes/:id', authenticateToken, requireRole('admin'), (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  const clientIp = getClientIp(req);

  try {
    db.deleteClass(id);
    db.addAuditLog({
      userId: req.user!.id,
      username: req.user!.username,
      action: 'DELETE_CLASS',
      resource: 'CLASSES',
      resourceId: id,
      details: `Menghapus kelas ID ${id}`,
      ipAddress: clientIp,
      userAgent: req.headers['user-agent'] || 'Unknown',
    });
    return res.json({ success: true, message: 'Kelas berhasil dihapus' });
  } catch (err: any) {
    return res.status(400).json({ success: false, message: err.message || 'Gagal menghapus kelas' });
  }
});

// 13b. JURUSAN / DEPARTMENTS CRUD (Admin manage, Teacher read)
app.get('/api/departments', authenticateToken, requireRole('admin', 'teacher'), (_req: AuthenticatedRequest, res: Response) => {
  const departments = db.getDepartments();
  return res.json({ success: true, departments });
});

app.post('/api/departments', authenticateToken, requireRole('admin'), (req: AuthenticatedRequest, res: Response) => {
  const { code, name, description } = req.body || {};
  const clientIp = getClientIp(req);

  try {
    const department = db.createDepartment({
      code: String(code || ''),
      name: String(name || ''),
      description: description !== undefined ? String(description) : '',
    });
    db.addAuditLog({
      userId: req.user!.id,
      username: req.user!.username,
      action: 'CREATE_DEPARTMENT',
      resource: 'DEPARTMENTS',
      resourceId: department.id,
      details: `Menambahkan jurusan baru: ${department.code} — ${department.name}`,
      ipAddress: clientIp,
      userAgent: req.headers['user-agent'] || 'Unknown',
    });
    return res.status(201).json({ success: true, message: 'Jurusan berhasil ditambahkan', department });
  } catch (err: any) {
    return res.status(400).json({ success: false, message: err.message || 'Gagal menambahkan jurusan' });
  }
});

app.put('/api/departments/:id', authenticateToken, requireRole('admin'), (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  const { code, name, description } = req.body || {};
  const clientIp = getClientIp(req);

  try {
    const department = db.updateDepartment(id, {
      code: code !== undefined ? String(code) : undefined,
      name: name !== undefined ? String(name) : undefined,
      description: description !== undefined ? String(description) : undefined,
    });
    db.addAuditLog({
      userId: req.user!.id,
      username: req.user!.username,
      action: 'UPDATE_DEPARTMENT',
      resource: 'DEPARTMENTS',
      resourceId: id,
      details: `Memperbarui data jurusan: ${department.code} — ${department.name}`,
      ipAddress: clientIp,
      userAgent: req.headers['user-agent'] || 'Unknown',
    });
    return res.json({ success: true, message: 'Data jurusan berhasil diperbarui', department });
  } catch (err: any) {
    return res.status(400).json({ success: false, message: err.message || 'Gagal memperbarui jurusan' });
  }
});

app.delete('/api/departments/:id', authenticateToken, requireRole('admin'), (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  const clientIp = getClientIp(req);

  try {
    db.deleteDepartment(id);
    db.addAuditLog({
      userId: req.user!.id,
      username: req.user!.username,
      action: 'DELETE_DEPARTMENT',
      resource: 'DEPARTMENTS',
      resourceId: id,
      details: `Menghapus jurusan ID ${id}`,
      ipAddress: clientIp,
      userAgent: req.headers['user-agent'] || 'Unknown',
    });
    return res.json({ success: true, message: 'Jurusan berhasil dihapus' });
  } catch (err: any) {
    return res.status(400).json({ success: false, message: err.message || 'Gagal menghapus jurusan' });
  }
});

// 14. PUT /api/profile (Self-profile update for all roles)
app.put('/api/profile', authenticateToken, (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  const { fullName, email, schoolId, currentPassword, newPassword } = req.body;
  const clientIp = getClientIp(req);

  try {
    const user = db.findUserById(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: 'Pengguna tidak ditemukan' });
    }

    // If changing password, verify current password first
    if (newPassword) {
      if (!currentPassword) {
        return res.status(400).json({ success: false, message: 'Password saat ini diperlukan untuk mengubah password' });
      }
      const isMatch = bcrypt.compareSync(currentPassword, user.passwordHash);
      if (!isMatch) {
        return res.status(400).json({ success: false, message: 'Password saat ini salah' });
      }
      if (newPassword.length < 6) {
        return res.status(400).json({ success: false, message: 'Password baru minimal 6 karakter' });
      }
      db.resetPassword(userId, newPassword);
    }

    // Update profile info (roles cannot be changed by user themselves!)
    const updated = db.updateUser(userId, {
      fullName: fullName !== undefined ? fullName : user.fullName,
      email: email !== undefined ? email : user.email,
      schoolId: schoolId !== undefined ? schoolId : user.schoolId,
    });

    db.addAuditLog({
      userId: user.id,
      username: user.username,
      action: 'UPDATE_PROFILE',
      resource: 'PROFILE',
      details: `Pengguna memperbarui data profil mandiri`,
      ipAddress: clientIp,
      userAgent: req.headers['user-agent'] || 'Unknown',
    });

    return res.json({
      success: true,
      message: 'Profil berhasil diperbarui',
      user: updated,
    });
  } catch (err: any) {
    return res.status(400).json({ success: false, message: err.message || 'Gagal memperbarui profil' });
  }
});

// ==========================================
// TAHAP 2: QUESTION BANK & EXAM API ROUTES
// ==========================================

// 15. GET /api/subjects (Admin & Teacher)
app.get('/api/subjects', authenticateToken, requireRole('admin', 'teacher'), (req: AuthenticatedRequest, res: Response) => {
  const subjects = db.getSubjects();
  return res.json({ success: true, subjects });
});

// 15b. POST /api/subjects (Admin only)
app.post('/api/subjects', authenticateToken, requireRole('admin'), (req: AuthenticatedRequest, res: Response) => {
  const { code, name, department } = req.body || {};
  const clientIp = getClientIp(req);

  if (!code || !name) {
    return res.status(400).json({ success: false, message: 'Kode dan nama mata pelajaran wajib diisi' });
  }

  try {
    const subject = db.createSubject({
      code: String(code),
      name: String(name),
      department: department ? String(department) : 'Umum',
    });

    db.addAuditLog({
      userId: req.user!.id,
      username: req.user!.username,
      action: 'CREATE_SUBJECT',
      resource: 'SUBJECT_MANAGEMENT',
      resourceId: subject.id,
      details: `Menambahkan mata pelajaran ${subject.code} - ${subject.name} (${subject.department})`,
      ipAddress: clientIp,
      userAgent: req.headers['user-agent'] || 'Unknown',
    });

    return res.status(201).json({
      success: true,
      message: 'Mata pelajaran berhasil ditambahkan',
      subject,
    });
  } catch (err: any) {
    return res.status(400).json({ success: false, message: err.message || 'Gagal menambahkan mata pelajaran' });
  }
});

// 15c. PUT /api/subjects/:id (Admin only)
app.put('/api/subjects/:id', authenticateToken, requireRole('admin'), (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  const { code, name, department } = req.body || {};
  const clientIp = getClientIp(req);

  try {
    const subject = db.updateSubject(id, {
      code: code !== undefined ? String(code) : undefined,
      name: name !== undefined ? String(name) : undefined,
      department: department !== undefined ? String(department) : undefined,
    });
    if (!subject) {
      return res.status(404).json({ success: false, message: 'Mata pelajaran tidak ditemukan' });
    }

    db.addAuditLog({
      userId: req.user!.id,
      username: req.user!.username,
      action: 'UPDATE_SUBJECT',
      resource: 'SUBJECT_MANAGEMENT',
      resourceId: subject.id,
      details: `Memperbarui mata pelajaran ${subject.code} - ${subject.name} (${subject.department})`,
      ipAddress: clientIp,
      userAgent: req.headers['user-agent'] || 'Unknown',
    });

    return res.json({
      success: true,
      message: 'Mata pelajaran berhasil diperbarui',
      subject,
    });
  } catch (err: any) {
    return res.status(400).json({ success: false, message: err.message || 'Gagal memperbarui mata pelajaran' });
  }
});

// 15d. DELETE /api/subjects/:id (Admin only)
app.delete('/api/subjects/:id', authenticateToken, requireRole('admin'), (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  const clientIp = getClientIp(req);

  try {
    const existing = db.getSubjects().find((s) => s.id === id);
    const deleted = db.deleteSubject(id);
    if (!deleted) {
      return res.status(404).json({ success: false, message: 'Mata pelajaran tidak ditemukan' });
    }
    db.addAuditLog({
      userId: req.user!.id,
      username: req.user!.username,
      action: 'DELETE_SUBJECT',
      resource: 'SUBJECT_MANAGEMENT',
      resourceId: id,
      details: `Menghapus mata pelajaran ${existing ? `${existing.code} - ${existing.name}` : id}`,
      ipAddress: clientIp,
      userAgent: req.headers['user-agent'] || 'Unknown',
    });

    return res.json({
      success: true,
      message: `Mata pelajaran ${existing?.name || ''} berhasil dihapus`.trim(),
    });
  } catch (err: any) {
    return res.status(400).json({ success: false, message: err.message || 'Gagal menghapus mata pelajaran' });
  }
});

// 15b. POST /api/uploads/question-image (Admin & Teacher: upload lampiran gambar soal ke Supabase Storage / Data URL)
app.post('/api/uploads/question-image', authenticateToken, requireRole('admin', 'teacher'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { dataUrl, fileName, mimeType } = req.body || {};
    if (typeof dataUrl !== 'string' || !dataUrl.trim()) {
      return res.status(400).json({ success: false, message: 'Data gambar wajib disertakan' });
    }

    const allowedMimes = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/gif', 'image/webp']);
    const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
    const detectedMime = match ? match[1].toLowerCase() : String(mimeType || '').toLowerCase();
    const base64Body = match ? match[2] : dataUrl;

    if (!allowedMimes.has(detectedMime)) {
      return res.status(400).json({ success: false, message: 'Format gambar harus PNG, JPG, GIF, atau WebP' });
    }

    const buffer = Buffer.from(base64Body, 'base64');
    if (buffer.length === 0 || buffer.length > 2 * 1024 * 1024) {
      return res.status(400).json({ success: false, message: 'Ukuran gambar maksimal 2 MB' });
    }

    const safeFileName = typeof fileName === 'string' && fileName.trim() ? path.basename(fileName.trim()) : 'soal.png';
    const normalizedMime = detectedMime === 'image/jpg' ? 'image/jpeg' : detectedMime;
    const url = await db.uploadQuestionImage(buffer, safeFileName, normalizedMime);

    return res.json({
      success: true,
      url,
      fileName: safeFileName,
    });
  } catch (err: any) {
    return res.status(400).json({ success: false, message: err.message || 'Gagal mengunggah gambar soal' });
  }
});

// 16. GET /api/questions (Admin & Teacher - Siswa forbidden!)
app.get('/api/questions', authenticateToken, requireRole('admin', 'teacher'), (req: AuthenticatedRequest, res: Response) => {
  const { search, subjectId, gradeLevel, type, difficulty, status, authorId, page, limit } = req.query;

  const result = db.getQuestions({
    search: search ? String(search) : undefined,
    subjectId: subjectId ? String(subjectId) : undefined,
    gradeLevel: gradeLevel ? String(gradeLevel) : undefined,
    type: type ? String(type) : undefined,
    difficulty: difficulty ? String(difficulty) : undefined,
    status: status ? String(status) : undefined,
    authorId: authorId ? String(authorId) : undefined,
    requesterRole: req.user!.role,
    requesterId: req.user!.id,
    page: page ? parseInt(String(page), 10) : 1,
    limit: limit ? parseInt(String(limit), 10) : 10,
  });

  return res.json({ success: true, ...result });
});

// 16b. POST /api/questions/import (Admin & Teacher: batch import questions)
app.post('/api/questions/import', authenticateToken, requireRole('admin', 'teacher'), (req: AuthenticatedRequest, res: Response) => {
  const { rows } = req.body || {};
  const clientIp = getClientIp(req);

  if (!Array.isArray(rows) || rows.length === 0) {
    return res.status(400).json({ success: false, message: 'Data impor soal tidak boleh kosong' });
  }
  if (rows.length > 500) {
    return res.status(400).json({ success: false, message: 'Maksimal 500 butir soal per impor' });
  }

  const user = db.findUserById(req.user!.id);
  if (!user) return res.status(401).json({ success: false, message: 'User tidak ditemukan' });

  const outcome = db.importQuestionsBatch(rows, { id: user.id, fullName: user.fullName });

  db.addAuditLog({
    userId: user.id,
    username: user.username,
    action: 'IMPORT_QUESTIONS',
    resource: 'QUESTION_BANK',
    details: `Impor massal soal: ${outcome.createdCount} berhasil, ${outcome.skippedCount} dilewati`,
    ipAddress: clientIp,
    userAgent: req.headers['user-agent'] || 'Unknown',
  });

  return res.json({
    success: true,
    message: `Impor soal selesai: ${outcome.createdCount} berhasil, ${outcome.skippedCount} dilewati`,
    ...outcome,
  });
});

// 16c. GET /api/questions/export (Admin & Teacher: export CSV scoped by role)
app.get('/api/questions/export', authenticateToken, requireRole('admin', 'teacher'), (req: AuthenticatedRequest, res: Response) => {
  const csvContent = db.exportQuestionsCsv({
    id: req.user!.id,
    role: req.user!.role as 'admin' | 'teacher',
  });

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="bank-soal-cbt46-${Date.now()}.csv"`);
  return res.send(csvContent);
});

// 17. POST /api/questions (Admin & Teacher: create question with options and key)
app.post('/api/questions', authenticateToken, requireRole('admin', 'teacher'), (req: AuthenticatedRequest, res: Response) => {
  const {
    subjectId,
    subjectName,
    gradeLevel,
    major,
    topic,
    type,
    questionText,
    imageUrl,
    attachmentName,
    options,
    weight,
    difficulty,
    status,
    correctOptionIds,
    acceptedAnswers,
    caseSensitive,
    essayRubric,
    scoringMethod,
    explanation,
  } = req.body;
  const clientIp = getClientIp(req);

  try {
    const user = db.findUserById(req.user!.id);
    if (!user) return res.status(401).json({ success: false, message: 'User tidak ditemukan' });

    let finalSubjectName = subjectName;
    if (!finalSubjectName && subjectId) {
      const sbj = db.findSubjectById(subjectId);
      if (sbj) finalSubjectName = sbj.name;
    }

    const { question, answerKey } = db.createQuestion(
      {
        subjectId,
        subjectName: finalSubjectName || 'Mata Pelajaran',
        gradeLevel: gradeLevel || 'XII',
        major: major || 'Semua',
        topic: topic || 'Umum',
        type: type || 'single_choice',
        questionText,
        imageUrl,
        attachmentName,
        options: options || [],
        weight: Number(weight) || 10,
        difficulty: difficulty || 'medium',
        status: status || 'active',
        authorId: user.id,
        authorName: user.fullName,
      },
      {
        correctOptionIds: correctOptionIds || [],
        acceptedAnswers,
        caseSensitive,
        essayRubric,
        scoringMethod,
        explanation,
      },
      { id: user.id, fullName: user.fullName }
    );

    db.addAuditLog({
      userId: user.id,
      username: user.username,
      action: 'CREATE_QUESTION',
      resource: 'QUESTION_BANK',
      resourceId: question.id,
      details: `Membuat soal baru (${question.type.toUpperCase()}) pada mapel ${question.subjectName}`,
      ipAddress: clientIp,
      userAgent: req.headers['user-agent'] || 'Unknown',
    });

    return res.status(201).json({
      success: true,
      message: 'Soal berhasil disimpan ke Bank Soal',
      question,
      answerKey,
    });
  } catch (err: any) {
    return res.status(400).json({ success: false, message: err.message || 'Gagal membuat soal' });
  }
});

// 18. GET /api/questions/:id (Admin & Teacher)
app.get('/api/questions/:id', authenticateToken, requireRole('admin', 'teacher'), (req: AuthenticatedRequest, res: Response) => {
  const question = db.findQuestionById(req.params.id);
  if (!question) {
    return res.status(404).json({ success: false, message: 'Soal tidak ditemukan' });
  }

  // If teacher, ensure question belongs to them or return 403
  if (req.user!.role === 'teacher' && question.authorId !== req.user!.id) {
    return res.status(403).json({ success: false, message: 'Akses ditolak: Anda tidak memiliki akses ke soal guru lain' });
  }

  // Answer key strictly retrieved for author/admin
  const answerKey = db.getAnswerKey(question.id);

  return res.json({
    success: true,
    question,
    answerKey,
  });
});

// 19. PUT /api/questions/:id (Admin & Teacher Owner)
app.put('/api/questions/:id', authenticateToken, requireRole('admin', 'teacher'), (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  const clientIp = getClientIp(req);
  const {
    questionText,
    imageUrl,
    attachmentName,
    subjectId,
    subjectName,
    gradeLevel,
    major,
    topic,
    options,
    weight,
    difficulty,
    status,
    correctOptionIds,
    acceptedAnswers,
    caseSensitive,
    essayRubric,
    scoringMethod,
    explanation,
  } = req.body;

  try {
    const { question, answerKey } = db.updateQuestion(
      id,
      {
        questionText,
        imageUrl,
        attachmentName,
        subjectId,
        subjectName,
        gradeLevel,
        major,
        topic,
        options,
        weight: weight !== undefined ? Number(weight) : undefined,
        difficulty,
        status,
      },
      correctOptionIds !== undefined ||
      acceptedAnswers !== undefined ||
      caseSensitive !== undefined ||
      essayRubric !== undefined ||
      explanation !== undefined ||
      scoringMethod !== undefined
        ? {
            correctOptionIds,
            acceptedAnswers,
            caseSensitive,
            essayRubric,
            scoringMethod,
            explanation,
          }
        : undefined,
      { id: req.user!.id, role: req.user!.role as 'admin' | 'teacher' }
    );

    db.addAuditLog({
      userId: req.user!.id,
      username: req.user!.username,
      action: 'UPDATE_QUESTION',
      resource: 'QUESTION_BANK',
      resourceId: id,
      details: `Memperbarui butir soal ID ${id}`,
      ipAddress: clientIp,
      userAgent: req.headers['user-agent'] || 'Unknown',
    });

    return res.json({
      success: true,
      message: 'Soal berhasil diperbarui',
      question,
      answerKey,
    });
  } catch (err: any) {
    const code = err.message?.includes('Akses ditolak') ? 403 : 400;
    return res.status(code).json({ success: false, message: err.message || 'Gagal memperbarui soal' });
  }
});

// 20. DELETE /api/questions/:id (Admin & Teacher Owner)
app.delete('/api/questions/:id', authenticateToken, requireRole('admin', 'teacher'), (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  const clientIp = getClientIp(req);

  try {
    const result = db.deleteQuestion(id, { id: req.user!.id, role: req.user!.role as 'admin' | 'teacher' });

    db.addAuditLog({
      userId: req.user!.id,
      username: req.user!.username,
      action: 'DELETE_QUESTION',
      resource: 'QUESTION_BANK',
      resourceId: id,
      details: `Menghapus butir soal ID ${id} (Soft delete/archive)`,
      ipAddress: clientIp,
      userAgent: req.headers['user-agent'] || 'Unknown',
    });

    return res.json({
      success: true,
      message: 'Soal berhasil dihapus dari Bank Soal',
      ...result,
    });
  } catch (err: any) {
    const code = err.message?.includes('Akses ditolak') ? 403 : 400;
    return res.status(code).json({ success: false, message: err.message || 'Gagal menghapus soal' });
  }
});

// 21. POST /api/questions/:id/duplicate (Admin & Teacher Owner)
app.post('/api/questions/:id/duplicate', authenticateToken, requireRole('admin', 'teacher'), (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  const clientIp = getClientIp(req);

  try {
    const user = db.findUserById(req.user!.id)!;
    const duplicated = db.duplicateQuestion(id, {
      id: user.id,
      fullName: user.fullName,
      role: req.user!.role as 'admin' | 'teacher',
    });

    db.addAuditLog({
      userId: user.id,
      username: user.username,
      action: 'DUPLICATE_QUESTION',
      resource: 'QUESTION_BANK',
      resourceId: duplicated.id,
      details: `Menduplikasi butir soal ID ${id} menjadi draft baru ID ${duplicated.id}`,
      ipAddress: clientIp,
      userAgent: req.headers['user-agent'] || 'Unknown',
    });

    return res.status(201).json({
      success: true,
      message: 'Soal berhasil diduplikasi sebagai draft baru',
      question: duplicated,
    });
  } catch (err: any) {
    const code = err.message?.includes('Akses ditolak') ? 403 : 400;
    return res.status(code).json({ success: false, message: err.message || 'Gagal menduplikasi soal' });
  }
});

// 22. GET /api/questions/:id/preview (Admin & Teacher Owner)
app.get('/api/questions/:id/preview', authenticateToken, requireRole('admin', 'teacher'), (req: AuthenticatedRequest, res: Response) => {
  const question = db.findQuestionById(req.params.id);
  if (!question) {
    return res.status(404).json({ success: false, message: 'Soal tidak ditemukan' });
  }
  if (req.user!.role === 'teacher' && question.authorId !== req.user!.id) {
    return res.status(403).json({ success: false, message: 'Akses ditolak: Anda tidak memiliki akses ke soal guru lain' });
  }
  const answerKey = db.getAnswerKey(question.id);
  return res.json({
    success: true,
    preview: {
      question,
      answerKey,
    },
  });
});

// 23. GET /api/questions/:id/answer-key (STRICTLY Admin & Owner Teacher - Siswa FORBIDDEN!)
app.get('/api/questions/:id/answer-key', authenticateToken, requireRole('admin', 'teacher'), (req: AuthenticatedRequest, res: Response) => {
  const question = db.findQuestionById(req.params.id);
  if (!question) {
    return res.status(404).json({ success: false, message: 'Soal tidak ditemukan' });
  }

  if (req.user!.role === 'teacher' && question.authorId !== req.user!.id) {
    return res.status(403).json({ success: false, message: 'Akses ditolak: Kunci jawaban hanya dapat dilihat oleh pembuat soal atau Administrator' });
  }

  const answerKey = db.getAnswerKey(question.id);
  if (!answerKey) {
    return res.status(404).json({ success: false, message: 'Kunci jawaban belum disetel' });
  }

  return res.json({ success: true, answerKey });
});

// 24. PUT /api/questions/:id/answer-key (STRICTLY Admin & Owner Teacher)
app.put('/api/questions/:id/answer-key', authenticateToken, requireRole('admin', 'teacher'), (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  const { correctOptionIds, acceptedAnswers, caseSensitive, essayRubric, scoringMethod, explanation } = req.body;
  const clientIp = getClientIp(req);

  try {
    const question = db.findQuestionById(id);
    if (!question) return res.status(404).json({ success: false, message: 'Soal tidak ditemukan' });

    if (req.user!.role === 'teacher' && question.authorId !== req.user!.id) {
      return res.status(403).json({ success: false, message: 'Akses ditolak: Anda bukan pembuat soal ini' });
    }

    const { answerKey } = db.updateQuestion(
      id,
      {},
      { correctOptionIds, acceptedAnswers, caseSensitive, essayRubric, scoringMethod, explanation },
      { id: req.user!.id, role: req.user!.role as 'admin' | 'teacher' }
    );

    db.addAuditLog({
      userId: req.user!.id,
      username: req.user!.username,
      action: 'UPDATE_ANSWER_KEY',
      resource: 'ANSWER_KEY',
      resourceId: id,
      details: `Memperbarui konfigurasi kunci jawaban & penilaian untuk soal ID ${id}`,
      ipAddress: clientIp,
      userAgent: req.headers['user-agent'] || 'Unknown',
    });

    return res.json({ success: true, message: 'Kunci jawaban berhasil diperbarui', answerKey });
  } catch (err: any) {
    return res.status(400).json({ success: false, message: err.message || 'Gagal memperbarui kunci jawaban' });
  }
});

// 25. GET /api/exams (All authenticated roles - Siswa only sees ready/locked exams, NO answers)
app.get('/api/exams', authenticateToken, (req: AuthenticatedRequest, res: Response) => {
  const { search, subjectId, status } = req.query;

  const exams = db.getExams({
    search: search ? String(search) : undefined,
    subjectId: subjectId ? String(subjectId) : undefined,
    status: status ? String(status) : undefined,
    requesterRole: req.user!.role,
    requesterId: req.user!.id,
  });

  return res.json({ success: true, exams });
});

// 26. POST /api/exams (Admin & Teacher: create exam)
app.post('/api/exams', authenticateToken, requireRole('admin', 'teacher'), (req: AuthenticatedRequest, res: Response) => {
  const {
    title,
    description,
    subjectId,
    targetGrade,
    targetClasses,
    startTime,
    endTime,
    teacherId,
    durationMinutes,
    passingScore,
    shuffleQuestions,
    shuffleOptions,
    reviewPolicy,
    autoPublishResults,
    examPassword,
    questionIds,
    status,
  } = req.body;
  const clientIp = getClientIp(req);

  try {
    const user = db.findUserById(req.user!.id)!;
    const exam = db.createExam(
      {
        title,
        description,
        subjectId,
        targetGrade,
        targetClasses,
        startTime,
        endTime,
        teacherId,
        durationMinutes: durationMinutes ? Number(durationMinutes) : undefined,
        passingScore: passingScore ? Number(passingScore) : undefined,
        shuffleQuestions,
        shuffleOptions,
        reviewPolicy,
        autoPublishResults,
        examPassword,
        questionIds,
        status,
      },
      { id: user.id, fullName: user.fullName, role: req.user!.role as 'admin' | 'teacher' }
    );

    db.addAuditLog({
      userId: user.id,
      username: user.username,
      action: 'CREATE_EXAM',
      resource: 'EXAMS',
      resourceId: exam.id,
      details: `Membuat paket ujian baru: "${exam.title}" (${exam.subjectName})`,
      ipAddress: clientIp,
      userAgent: req.headers['user-agent'] || 'Unknown',
    });

    return res.status(201).json({
      success: true,
      message: 'Paket ujian berhasil dibuat',
      exam,
    });
  } catch (err: any) {
    const code = err.message?.includes('Akses ditolak') ? 403 : 400;
    return res.status(code).json({ success: false, message: err.message || 'Gagal membuat ujian' });
  }
});

// 27. GET /api/exams/:id (All roles - For Siswa, answer keys are NEVER returned!)
app.get('/api/exams/:id', authenticateToken, (req: AuthenticatedRequest, res: Response) => {
  const exam = db.findExamById(req.params.id);
  if (!exam) {
    return res.status(404).json({ success: false, message: 'Ujian tidak ditemukan' });
  }

  // Teacher isolation: Teacher can only inspect own exam unless Admin
  if (req.user!.role === 'teacher' && exam.teacherId !== req.user!.id) {
    return res.status(403).json({ success: false, message: 'Akses ditolak: Anda tidak memiliki akses ke ujian guru lain' });
  }

  // Student can only see if ready or locked
  if (req.user!.role === 'student' && exam.status === 'draft') {
    return res.status(403).json({ success: false, message: 'Ujian masih berstatus draft dan belum dapat dilihat peserta' });
  }

  // Retrieve questions for this exam
  const questions = exam.questionIds
    .map((qid) => db.findQuestionById(qid))
    .filter((q): q is Question => q !== undefined);

  // If locked, also retrieve snapshots
  let snapshots: ExamQuestionSnapshot[] = [];
  if (exam.isLocked) {
    snapshots = db.getExamSnapshots(exam.id);
  }

  // Security: For Siswa, remove all answer keys and correctOptionIds from snapshots!
  if (req.user!.role === 'student') {
    snapshots = snapshots.map((s) => ({
      ...s,
      correctOptionIds: [],
      acceptedAnswers: undefined,
      essayRubric: undefined,
      explanation: undefined,
    }));
  }

  return res.json({
    success: true,
    exam: db.sanitizeExam(exam),
    questions,
    snapshots: snapshots.length > 0 ? snapshots : undefined,
  });
});

// 28. PUT /api/exams/:id (Admin & Owner Teacher)
app.put('/api/exams/:id', authenticateToken, requireRole('admin', 'teacher'), (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  const clientIp = getClientIp(req);

  try {
    const updated = db.updateExam(id, req.body, {
      id: req.user!.id,
      role: req.user!.role as 'admin' | 'teacher',
      fullName: req.user!.fullName,
    });

    db.addAuditLog({
      userId: req.user!.id,
      username: req.user!.username,
      action: 'UPDATE_EXAM',
      resource: 'EXAMS',
      resourceId: id,
      details: `Memperbarui konfigurasi ujian: "${updated.title}"`,
      ipAddress: clientIp,
      userAgent: req.headers['user-agent'] || 'Unknown',
    });

    return res.json({ success: true, message: 'Data ujian berhasil diperbarui', exam: updated });
  } catch (err: any) {
    const code = err.message?.includes('Akses ditolak') ? 403 : 400;
    return res.status(code).json({ success: false, message: err.message || 'Gagal memperbarui ujian' });
  }
});

// 29. DELETE /api/exams/:id (Admin & Owner Teacher)
app.delete('/api/exams/:id', authenticateToken, requireRole('admin', 'teacher'), (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  const clientIp = getClientIp(req);

  try {
    db.deleteExam(id, { id: req.user!.id, role: req.user!.role as 'admin' | 'teacher' });

    db.addAuditLog({
      userId: req.user!.id,
      username: req.user!.username,
      action: 'DELETE_EXAM',
      resource: 'EXAMS',
      resourceId: id,
      details: `Menghapus / mengarsipkan paket ujian ID ${id}`,
      ipAddress: clientIp,
      userAgent: req.headers['user-agent'] || 'Unknown',
    });

    return res.json({ success: true, message: 'Paket ujian berhasil dihapus' });
  } catch (err: any) {
    const code = err.message?.includes('Akses ditolak') ? 403 : 400;
    return res.status(code).json({ success: false, message: err.message || 'Gagal menghapus ujian' });
  }
});

// 30. POST /api/exams/:id/questions (Admin & Owner Teacher: add questions)
app.post('/api/exams/:id/questions', authenticateToken, requireRole('admin', 'teacher'), (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  const { questionIds } = req.body;

  if (!Array.isArray(questionIds) || questionIds.length === 0) {
    return res.status(400).json({ success: false, message: 'Daftar questionIds wajib berupa array' });
  }

  try {
    const exam = db.addQuestionsToExam(id, questionIds, {
      id: req.user!.id,
      role: req.user!.role as 'admin' | 'teacher',
    });
    return res.json({ success: true, message: 'Soal berhasil ditambahkan ke ujian', exam });
  } catch (err: any) {
    const code = err.message?.includes('Akses ditolak') ? 403 : 400;
    return res.status(code).json({ success: false, message: err.message || 'Gagal menambahkan soal' });
  }
});

// 31. DELETE /api/exams/:id/questions/:questionId (Admin & Owner Teacher)
app.delete('/api/exams/:id/questions/:questionId', authenticateToken, requireRole('admin', 'teacher'), (req: AuthenticatedRequest, res: Response) => {
  const { id, questionId } = req.params;

  try {
    const exam = db.removeQuestionFromExam(id, questionId, {
      id: req.user!.id,
      role: req.user!.role as 'admin' | 'teacher',
    });
    return res.json({ success: true, message: 'Soal berhasil dihapus dari ujian', exam });
  } catch (err: any) {
    const code = err.message?.includes('Akses ditolak') ? 403 : 400;
    return res.status(code).json({ success: false, message: err.message || 'Gagal menghapus soal dari ujian' });
  }
});

// 32. POST /api/exams/:id/validate (Admin & Owner Teacher)
app.post('/api/exams/:id/validate', authenticateToken, requireRole('admin', 'teacher'), (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;

  try {
    const validation = db.validateExam(id, {
      id: req.user!.id,
      role: req.user!.role as 'admin' | 'teacher',
    });
    return res.json({ success: true, validation });
  } catch (err: any) {
    const code = err.message?.includes('Akses ditolak') ? 403 : 400;
    return res.status(code).json({ success: false, message: err.message || 'Gagal memvalidasi ujian' });
  }
});

// 33. POST /api/exams/:id/lock (Admin & Owner Teacher: freeze immutable snapshot)
app.post('/api/exams/:id/lock', authenticateToken, requireRole('admin', 'teacher'), (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  const clientIp = getClientIp(req);

  try {
    const result = db.lockExam(id, {
      id: req.user!.id,
      role: req.user!.role as 'admin' | 'teacher',
    });

    db.addAuditLog({
      userId: req.user!.id,
      username: req.user!.username,
      action: 'LOCK_EXAM_SNAPSHOT',
      resource: 'EXAMS',
      resourceId: id,
      details: `Mengunci paket ujian "${result.exam.title}" dan membekukan ${result.snapshotCount} butir snapshot soal`,
      ipAddress: clientIp,
      userAgent: req.headers['user-agent'] || 'Unknown',
    });

    return res.json({
      success: true,
      message: `Ujian berhasil dikunci! ${result.snapshotCount} snapshot butir soal telah dibekukan dan siap dijadwalkan.`,
      exam: result.exam,
      snapshotCount: result.snapshotCount,
    });
  } catch (err: any) {
    const code = err.message?.includes('Akses ditolak') ? 403 : 400;
    return res.status(code).json({ success: false, message: err.message || 'Gagal mengunci ujian' });
  }
});

// 34. POST /api/exams/:id/duplicate (Admin & Teacher Owner)
app.post('/api/exams/:id/duplicate', authenticateToken, requireRole('admin', 'teacher'), (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  const clientIp = getClientIp(req);

  try {
    const user = db.findUserById(req.user!.id)!;
    const duplicated = db.duplicateExam(id, {
      id: user.id,
      fullName: user.fullName,
      role: req.user!.role as 'admin' | 'teacher',
    });

    db.addAuditLog({
      userId: user.id,
      username: user.username,
      action: 'DUPLICATE_EXAM',
      resource: 'EXAMS',
      resourceId: duplicated.id,
      details: `Menduplikasi ujian ID ${id} menjadi salinan draf ID ${duplicated.id}`,
      ipAddress: clientIp,
      userAgent: req.headers['user-agent'] || 'Unknown',
    });

    return res.status(201).json({
      success: true,
      message: 'Paket ujian berhasil diduplikasi sebagai draft baru',
      exam: duplicated,
    });
  } catch (err: any) {
    const code = err.message?.includes('Akses ditolak') ? 403 : 400;
    return res.status(code).json({ success: false, message: err.message || 'Gagal menduplikasi ujian' });
  }
});

// ==========================================
// TAHAP 3: JADWAL, SESI, TIMER & PENGERJAAN
// ==========================================

// 35. GET /api/server-time (Server-authoritative clock synchronization)
app.get('/api/server-time', (req: Request, res: Response) => {
  return res.json({
    success: true,
    serverTime: new Date().toISOString(),
    timestamp: Date.now(),
  });
});

// 36. GET /api/schedules (All roles with role-based filtering)
app.get('/api/schedules', authenticateToken, (req: AuthenticatedRequest, res: Response) => {
  const { search, subjectId, status } = req.query;
  const currentUser = db.findUserById(req.user!.id);

  const schedules = db.getSchedules({
    search: search ? String(search) : undefined,
    subjectId: subjectId ? String(subjectId) : undefined,
    status: status ? String(status) : undefined,
    requesterRole: req.user!.role,
    requesterId: req.user!.id,
    studentClass: currentUser?.className,
  });

  return res.json({ success: true, schedules });
});

// 37. POST /api/schedules (Admin only: create exam schedule)
app.post('/api/schedules', authenticateToken, requireRole('admin'), (req: AuthenticatedRequest, res: Response) => {
  const {
    examId,
    sessionName,
    targetClasses,
    assignedStudentIds,
    startTime,
    endTime,
    durationMinutes,
    token,
    requireToken,
    examPassword,
    status,
  } = req.body;
  const clientIp = getClientIp(req);

  try {
    const schedule = db.createSchedule(
      {
        examId,
        sessionName,
        targetClasses,
        assignedStudentIds,
        startTime,
        endTime,
        durationMinutes: durationMinutes ? Number(durationMinutes) : 90,
        token,
        requireToken: requireToken !== undefined ? requireToken : false,
        examPassword,
        status,
      },
      { id: req.user!.id, fullName: req.user!.fullName, role: req.user!.role as 'admin' | 'teacher' }
    );

    db.addAuditLog({
      userId: req.user!.id,
      username: req.user!.username,
      action: 'CREATE_SCHEDULE',
      resource: 'SCHEDULES',
      resourceId: schedule.id,
      details: `Menjadwalkan sesi ujian: "${schedule.sessionName}" untuk ujian ${schedule.examTitle}`,
      ipAddress: clientIp,
      userAgent: req.headers['user-agent'] || 'Unknown',
    });

    return res.status(201).json({
      success: true,
      message: 'Jadwal sesi ujian berhasil diterbitkan',
      schedule,
    });
  } catch (err: any) {
    const code = err.message?.includes('Akses ditolak') ? 403 : 400;
    return res.status(code).json({ success: false, message: err.message || 'Gagal membuat jadwal sesi' });
  }
});

// 38. GET /api/schedules/:id
app.get('/api/schedules/:id', authenticateToken, (req: AuthenticatedRequest, res: Response) => {
  const schedule = db.findScheduleById(req.params.id);
  if (!schedule) {
    return res.status(404).json({ success: false, message: 'Jadwal sesi tidak ditemukan' });
  }
  if (req.user!.role === 'teacher') {
    const exam = db.findExamById(schedule.examId);
    if (schedule.proctorId !== req.user!.id && exam?.teacherId !== req.user!.id) {
      return res.status(403).json({ success: false, message: 'Akses ditolak: Anda tidak memiliki akses ke jadwal guru lain' });
    }
  }
  if (req.user!.role === 'student') {
    const currentUser = db.findUserById(req.user!.id);
    if (!currentUser || !db.isStudentEligibleForSchedulePublic(schedule, currentUser)) {
      return res.status(403).json({ success: false, message: 'Akses ditolak: Jadwal sesi ini bukan untuk kelas Anda' });
    }
    return res.json({
      success: true,
      schedule: db.sanitizeSchedule(schedule, 'student', req.user!.id, currentUser.className),
    });
  }
  return res.json({ success: true, schedule: db.sanitizeSchedule(schedule, req.user!.role, req.user!.id) });
});

// 39. PUT /api/schedules/:id (Admin only)
app.put('/api/schedules/:id', authenticateToken, requireRole('admin'), (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  const clientIp = getClientIp(req);

  try {
    const updated = db.updateSchedule(id, req.body, {
      id: req.user!.id,
      role: req.user!.role as 'admin' | 'teacher',
    });

    db.addAuditLog({
      userId: req.user!.id,
      username: req.user!.username,
      action: 'UPDATE_SCHEDULE',
      resource: 'SCHEDULES',
      resourceId: id,
      details: `Memperbarui konfigurasi jadwal sesi "${updated.sessionName}" (Status: ${updated.status})`,
      ipAddress: clientIp,
      userAgent: req.headers['user-agent'] || 'Unknown',
    });

    return res.json({ success: true, message: 'Jadwal sesi berhasil diperbarui', schedule: updated });
  } catch (err: any) {
    const code = err.message?.includes('Akses ditolak') ? 403 : 400;
    return res.status(code).json({ success: false, message: err.message || 'Gagal memperbarui jadwal sesi' });
  }
});

// 40. DELETE /api/schedules/:id (Admin only)
app.delete('/api/schedules/:id', authenticateToken, requireRole('admin'), (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  const clientIp = getClientIp(req);

  try {
    db.deleteSchedule(id, { id: req.user!.id, role: req.user!.role as 'admin' | 'teacher' });

    db.addAuditLog({
      userId: req.user!.id,
      username: req.user!.username,
      action: 'CANCEL_SCHEDULE',
      resource: 'SCHEDULES',
      resourceId: id,
      details: `Membatalkan / mengarsipkan jadwal sesi ID ${id}`,
      ipAddress: clientIp,
      userAgent: req.headers['user-agent'] || 'Unknown',
    });

    return res.json({ success: true, message: 'Jadwal sesi ujian berhasil dibatalkan / diarsipkan' });
  } catch (err: any) {
    const code = err.message?.includes('Akses ditolak') ? 403 : 400;
    return res.status(code).json({ success: false, message: err.message || 'Gagal menghapus jadwal sesi' });
  }
});

// 41. GET /api/schedules/:id/proctoring (Admin & Teacher: live proctor monitor)
app.get('/api/schedules/:id/proctoring', authenticateToken, requireRole('admin', 'teacher'), (req: AuthenticatedRequest, res: Response) => {
  try {
    const proctoring = db.getScheduleProctoring(req.params.id, {
      id: req.user!.id,
      role: req.user!.role as 'admin' | 'teacher',
    });
    return res.json({ success: true, ...proctoring });
  } catch (err: any) {
    const code = err.message?.includes('Akses ditolak') ? 403 : 400;
    return res.status(code).json({ success: false, message: err.message || 'Gagal memuat monitoring pengawas' });
  }
});

// 42. POST /api/schedules/:id/start (Student: start or resume exam)
app.post('/api/schedules/:id/start', authenticateToken, requireRole('student'), async (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  const { token } = req.body;
  const clientIp = getClientIp(req);
  const userAgent = req.headers['user-agent'] || 'CBT-Client';

  try {
    if (db.isUsingSupabase()) {
      await db.forceRefreshFromSupabase();
    }
    const userObj = db.findUserById(req.user!.id);
    if (!userObj) {
      return res.status(404).json({ success: false, message: 'Data akun siswa tidak ditemukan' });
    }

    const result = db.startStudentExam(
      id,
      db.sanitizeUser(userObj),
      token,
      clientIp,
      userAgent
    );

    db.addAuditLog({
      userId: req.user!.id,
      username: req.user!.username,
      action: 'START_EXAM_ATTEMPT',
      resource: 'EXAM_ATTEMPT',
      resourceId: result.attempt.id,
      details: `Siswa memulai pengerjaan ujian "${result.attempt.examTitle}" (Sisa waktu: ${Math.floor(result.remainingSeconds / 60)} menit)`,
      ipAddress: clientIp,
      userAgent,
    });

    await db.flush();

    return res.json({
      success: true,
      message: 'Sesi ujian berhasil dimulai',
      ...result,
    });
  } catch (err: any) {
    return res.status(400).json({ success: false, message: err.message || 'Gagal memulai ujian' });
  }
});

// 42b. GET /api/student-exam/status/:scheduleId (Waiting room server-time polling — zero question leakage)
app.get('/api/student-exam/status/:scheduleId', authenticateToken, requireRole('student'), (req: AuthenticatedRequest, res: Response) => {
  try {
    const userObj = db.findUserById(req.user!.id);
    if (!userObj) {
      return res.status(404).json({ success: false, message: 'Data akun siswa tidak ditemukan' });
    }
    const statusInfo = db.getStudentExamStatus(req.params.scheduleId, db.sanitizeUser(userObj));
    return res.json({ success: true, sessionInfo: statusInfo });
  } catch (err: any) {
    const code = err.statusCode || 400;
    return res.status(code).json({ success: false, message: err.message || 'Gagal memuat status ujian' });
  }
});

// 43. POST /api/attempts/:id/answer (Student: autosave answer with out-of-order protection)
app.post('/api/attempts/:id/answer', authenticateToken, requireRole('student'), async (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  const { questionId, selectedOptionIds, essayAnswer, isDoubtful, clientUpdatedAt } = req.body;

  if (!questionId) {
    return res.status(400).json({ success: false, message: 'questionId wajib disertakan' });
  }

  try {
    let result;
    try {
      result = db.saveStudentAnswer(id, req.user!.id, {
        questionId,
        selectedOptionIds,
        essayAnswer,
        isDoubtful,
        clientUpdatedAt,
      });
    } catch (err: any) {
      if (db.isUsingSupabase() && String(err?.message || '').includes('tidak ditemukan')) {
        await db.forceRefreshFromSupabase();
        result = db.saveStudentAnswer(id, req.user!.id, {
          questionId,
          selectedOptionIds,
          essayAnswer,
          isDoubtful,
          clientUpdatedAt,
        });
      } else {
        throw err;
      }
    }

    await db.flush();

    return res.json({ ...result });
  } catch (err: any) {
    return res.status(400).json({ success: false, message: err.message || 'Gagal menyimpan jawaban' });
  }
});

// 44. POST /api/attempts/:id/submit (Student or Proctor: submit exam)
app.post('/api/attempts/:id/submit', authenticateToken, async (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  const clientIp = getClientIp(req);
  const fallbackAnswers = req.body?.answers;

  try {
    if (db.isUsingSupabase()) {
      await db.forceRefreshFromSupabase();
    }
    const result = db.submitStudentExam(id, req.user!.id, false, fallbackAnswers);

    db.addAuditLog({
      userId: req.user!.id,
      username: req.user!.username,
      action: 'SUBMIT_EXAM',
      resource: 'EXAM_ATTEMPT',
      resourceId: id,
      details: `Siswa mengumpulkan lembar jawaban ujian "${result.attempt.examTitle}". Skor: ${result.totalScore}/${result.maxScore} (${result.percentage}%)`,
      ipAddress: clientIp,
      userAgent: req.headers['user-agent'] || 'Unknown',
    });

    await db.flush();

    return res.json({
      success: true,
      message: 'Jawaban ujian Anda berhasil dikumpulkan dan tersimpan di server',
      ...result,
    });
  } catch (err: any) {
    const code = err.message?.includes('Akses ditolak') ? 403 : err.message?.includes('tidak ditemukan') ? 404 : 400;
    return res.status(code).json({ success: false, message: err.message || 'Gagal mengumpulkan ujian' });
  }
});

// 45. POST /api/attempts/:id/violation (Student: record anti-cheat tab switch/exit fullscreen)
app.post('/api/attempts/:id/violation', authenticateToken, requireRole('student'), (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  const { type } = req.body;

  const count = db.recordViolation(id, req.user!.id, type || 'tab_switch');
  return res.json({ success: true, violationsCount: count });
});

// 46. GET /api/attempts/:id
app.get('/api/attempts/:id', authenticateToken, (req: AuthenticatedRequest, res: Response) => {
  const attempt = db.getStudentAttempt(req.params.id, {
    id: req.user!.id,
    role: req.user!.role as 'admin' | 'teacher' | 'student',
  });

  if (!attempt) {
    return res.status(404).json({ success: false, message: 'Lembar pengerjaan tidak ditemukan' });
  }

  return res.json({ success: true, attempt });
});

// ==========================================
// TAHAP 4: PENILAIAN, HASIL, KOREKSI & MONITORING
// ==========================================

// 47. GET /api/exam-results (Role-based results listing)
app.get('/api/exam-results', authenticateToken, (req: AuthenticatedRequest, res: Response) => {
  const { search, studentClass, examId, subjectId, status, page, limit } = req.query;

  try {
    const data = db.getExamResults({
      search: search ? String(search) : undefined,
      studentClass: studentClass ? String(studentClass) : undefined,
      examId: examId ? String(examId) : undefined,
      subjectId: subjectId ? String(subjectId) : undefined,
      status: status ? String(status) : undefined,
      requesterRole: req.user!.role,
      requesterId: req.user!.id,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
    });

    return res.json({ success: true, ...data });
  } catch (err: any) {
    return res.status(400).json({ success: false, message: err.message || 'Gagal memuat hasil ujian' });
  }
});

// 48. GET /api/exam-results/:id
app.get('/api/exam-results/:id', authenticateToken, (req: AuthenticatedRequest, res: Response) => {
  try {
    const result = db.getExamResultById(req.params.id);
    if (!result) {
      return res.status(404).json({ success: false, message: 'Hasil ujian tidak ditemukan' });
    }

    // Role check: Student can only view own published result; Teacher only own exam result
    if (req.user!.role === 'student') {
      if (result.studentId !== req.user!.id) {
        return res.status(403).json({ success: false, message: 'Akses ditolak: Anda tidak memiliki wewenang melihat nilai siswa lain' });
      }
      if (!result.isPublished) {
        return res.status(403).json({ success: false, message: 'Hasil ujian belum dipublikasikan oleh sekolah' });
      }
    } else if (req.user!.role === 'teacher') {
      const exam = db.findExamById(result.examId);
      if (!exam || exam.teacherId !== req.user!.id) {
        return res.status(403).json({ success: false, message: 'Akses ditolak: Anda hanya dapat melihat hasil ujian milik Anda sendiri' });
      }
    }

    return res.json({ success: true, result });
  } catch (err: any) {
    return res.status(400).json({ success: false, message: err.message || 'Gagal memuat hasil ujian' });
  }
});

// 49. GET /api/exam-results/:id/details (Detailed question-by-question scoring and change log)
app.get('/api/exam-results/:id/details', authenticateToken, (req: AuthenticatedRequest, res: Response) => {
  try {
    const details = db.getExamResultDetails(req.params.id, {
      id: req.user!.id,
      role: req.user!.role,
    });
    return res.json({ success: true, ...details });
  } catch (err: any) {
    const statusCode = err.message.includes('Akses ditolak') ? 403 : 404;
    return res.status(statusCode).json({ success: false, message: err.message || 'Gagal memuat rincian hasil' });
  }
});

// 50. GET /api/essay-grading (Legacy queue — empty because CBT 46 uses full auto-grading)
app.get('/api/essay-grading', authenticateToken, requireRole('admin', 'teacher'), (_req: AuthenticatedRequest, res: Response) => {
  return res.json({ success: true, essays: [] });
});

// 51. PUT /api/essay-grading/:id (Disabled — full auto-grading only)
app.put('/api/essay-grading/:id', authenticateToken, requireRole('admin', 'teacher'), (_req: AuthenticatedRequest, res: Response) => {
  return res.status(400).json({
    success: false,
    message: 'CBT 46 menggunakan penilaian otomatis penuh; koreksi esai manual dinonaktifkan.',
  });
});

// 52. POST /api/exam-attempts/:id/grade (Recalculate and grade attempt)
app.post('/api/exam-attempts/:id/grade', authenticateToken, requireRole('admin', 'teacher'), (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  const clientIp = getClientIp(req);

  try {
    if (req.user!.role === 'teacher') {
      const attempt = db.getStudentAttempt(id, { id: req.user!.id, role: 'teacher' });
      if (!attempt) return res.status(404).json({ success: false, message: 'Lembar pengerjaan tidak ditemukan' });
      const exam = db.findExamById(attempt.examId);
      if (!exam || exam.teacherId !== req.user!.id) {
        return res.status(403).json({ success: false, message: 'Akses ditolak: Anda hanya dapat menilai ujian milik Anda sendiri' });
      }
    }

    const grading = db.gradeExamAttempt(id, { recompute: true });

    db.addAuditLog({
      userId: req.user!.id,
      username: req.user!.username,
      action: 'GRADE_ATTEMPT',
      resource: 'EXAM_ATTEMPT',
      resourceId: id,
      details: `Menjalankan proses penilaian untuk lembar pengerjaan ID ${id}`,
      ipAddress: clientIp,
      userAgent: req.headers['user-agent'] || 'Unknown',
    });

    return res.json({
      success: true,
      message: 'Penilaian otomatis lembar ujian berhasil diproses',
      ...grading,
    });
  } catch (err: any) {
    const code = err.message?.includes('Akses ditolak') ? 403 : 400;
    return res.status(code).json({ success: false, message: err.message || 'Gagal memproses penilaian' });
  }
});

// 53. POST /api/exam-results/:id/publish (Admin only: Publish student grade)
app.post('/api/exam-results/:id/publish', authenticateToken, requireRole('admin'), (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  const { notes } = req.body;
  const clientIp = getClientIp(req);

  try {
    const result = db.publishExamResult(
      id,
      {
        id: req.user!.id,
        fullName: req.user!.fullName,
        role: req.user!.role,
      },
      notes
    );

    db.addAuditLog({
      userId: req.user!.id,
      username: req.user!.username,
      action: 'PUBLISH_EXAM_GRADE',
      resource: 'EXAM_RESULTS',
      resourceId: id,
      details: `Mempublikasikan nilai ujian siswa "${result.studentName}" (${result.examTitle}) - Skor: ${result.finalScore}`,
      ipAddress: clientIp,
      userAgent: req.headers['user-agent'] || 'Unknown',
    });

    return res.json({
      success: true,
      message: 'Nilai ujian berhasil dipublikasikan dan sekarang dapat dilihat oleh siswa',
      result,
    });
  } catch (err: any) {
    const code = err.message?.includes('Akses ditolak') ? 403 : 400;
    return res.status(code).json({ success: false, message: err.message || 'Gagal mempublikasikan nilai' });
  }
});

// 54. POST /api/exam-results/:id/unpublish (Admin only: Retract publication)
app.post('/api/exam-results/:id/unpublish', authenticateToken, requireRole('admin'), (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  const { reason } = req.body;
  const clientIp = getClientIp(req);

  try {
    const result = db.unpublishExamResult(
      id,
      {
        id: req.user!.id,
        fullName: req.user!.fullName,
        role: req.user!.role,
      },
      reason
    );

    db.addAuditLog({
      userId: req.user!.id,
      username: req.user!.username,
      action: 'UNPUBLISH_EXAM_GRADE',
      resource: 'EXAM_RESULTS',
      resourceId: id,
      details: `Menarik publikasi nilai siswa "${result.studentName}" (${result.examTitle}). Alasan: "${reason}"`,
      ipAddress: clientIp,
      userAgent: req.headers['user-agent'] || 'Unknown',
    });

    return res.json({
      success: true,
      message: 'Publikasi nilai berhasil ditarik',
      result,
    });
  } catch (err: any) {
    const code = err.message?.includes('Akses ditolak') ? 403 : 400;
    return res.status(code).json({ success: false, message: err.message || 'Gagal menarik publikasi nilai' });
  }
});

// 55. POST /api/exam-results/:id/regrade (Recalculate automatic scores and finalize)
app.post('/api/exam-results/:id/regrade', authenticateToken, requireRole('admin', 'teacher'), (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  const clientIp = getClientIp(req);

  try {
    const result = db.getExamResultById(id);
    if (!result) {
      return res.status(404).json({ success: false, message: 'Hasil ujian tidak ditemukan' });
    }
    if (req.user!.role === 'teacher') {
      const exam = db.findExamById(result.examId);
      if (!exam || exam.teacherId !== req.user!.id) {
        return res.status(403).json({ success: false, message: 'Akses ditolak: Anda hanya dapat menilai ulang ujian milik Anda sendiri' });
      }
    }

    const regraded = db.gradeExamAttempt(result.attemptId, { recompute: true });

    db.addAuditLog({
      userId: req.user!.id,
      username: req.user!.username,
      action: 'REGRADE_EXAM_RESULT',
      resource: 'EXAM_RESULTS',
      resourceId: id,
      details: `Penilaian ulang hasil ujian siswa "${result.studentName}". Skor baru: ${regraded.result.finalScore}`,
      ipAddress: clientIp,
      userAgent: req.headers['user-agent'] || 'Unknown',
    });

    return res.json({
      success: true,
      message: 'Hasil ujian berhasil dinilai ulang',
      ...regraded,
    });
  } catch (err: any) {
    const code = err.message?.includes('Akses ditolak') ? 403 : 400;
    return res.status(code).json({ success: false, message: err.message || 'Gagal menilai ulang' });
  }
});

// 56. POST /api/exam-results/:id/adjust-score (Disabled — full auto-grading only)
app.post('/api/exam-results/:id/adjust-score', authenticateToken, requireRole('admin', 'teacher'), (_req: AuthenticatedRequest, res: Response) => {
  return res.status(400).json({
    success: false,
    message: 'CBT 46 menggunakan penilaian otomatis penuh; penyesuaian nilai manual dinonaktifkan.',
  });
});

// 56b. GET /api/exams/:id/item-analysis (Admin & Teacher owner: Per-question item difficulty & pass rate)
app.get('/api/exams/:id/item-analysis', authenticateToken, requireRole('admin', 'teacher'), (req: AuthenticatedRequest, res: Response) => {
  try {
    const analysis = db.getExamItemAnalysis(req.params.id, {
      id: req.user!.id,
      role: req.user!.role,
    });
    return res.json({ success: true, ...analysis });
  } catch (err: any) {
    const code = err.message?.includes('Akses ditolak')
      ? 403
      : err.message?.includes('tidak ditemukan')
      ? 404
      : 400;
    return res.status(code).json({ success: false, message: err.message || 'Gagal memuat analisis butir soal' });
  }
});

// 57. GET /api/exam-sessions/:id/monitoring (Real-time CBT session monitoring)
app.get('/api/exam-sessions/:id/monitoring', authenticateToken, requireRole('admin', 'teacher'), (req: AuthenticatedRequest, res: Response) => {
  try {
    const monitoring = db.getExamSessionMonitoring(req.params.id, {
      id: req.user!.id,
      role: req.user!.role,
    });
    return res.json({ success: true, monitoring });
  } catch (err: any) {
    const code = err.message?.includes('Akses ditolak') ? 403 : 400;
    return res.status(code).json({ success: false, message: err.message || 'Gagal memuat monitoring sesi' });
  }
});

// 57b. POST /api/exam-sessions/:scheduleId/students/:studentId/allow-retake (Admin only)
app.post('/api/exam-sessions/:scheduleId/students/:studentId/allow-retake', authenticateToken, requireRole('admin'), (req: AuthenticatedRequest, res: Response) => {
  const { scheduleId, studentId } = req.params;
  const clientIp = getClientIp(req);

  try {
    const outcome = db.allowStudentRetake(scheduleId, studentId, {
      id: req.user!.id,
      fullName: req.user!.fullName,
      role: req.user!.role,
    });

    db.addAuditLog({
      userId: req.user!.id,
      username: req.user!.username,
      action: 'ALLOW_EXAM_RETAKE',
      resource: 'EXAM_ATTEMPT',
      resourceId: `${scheduleId}:${studentId}`,
      details: `Admin mengizinkan ujian ulang bagi siswa "${outcome.studentName}" pada ujian "${outcome.examTitle}"`,
      ipAddress: clientIp,
      userAgent: req.headers['user-agent'] || 'Unknown',
    });

    return res.json({
      success: true,
      message: `Izin ujian ulang berhasil diberikan untuk ${outcome.studentName}. Siswa kini dapat masuk kembali.`,
      ...outcome,
    });
  } catch (err: any) {
    return res.status(400).json({ success: false, message: err.message || 'Gagal memberikan izin ujian ulang' });
  }
});

// 58. GET /api/reports/exam-results (Admin & Teacher: Export CSV report scoped by role)
app.get('/api/reports/exam-results', authenticateToken, requireRole('admin', 'teacher'), (req: AuthenticatedRequest, res: Response) => {
  const { examId, studentClass } = req.query;
  const clientIp = getClientIp(req);

  try {
    const csvContent = db.getExamResultsReport({
      examId: examId ? String(examId) : undefined,
      studentClass: studentClass ? String(studentClass) : undefined,
      requesterRole: req.user!.role,
      requesterId: req.user!.id,
      format: 'csv',
    });

    db.addAuditLog({
      userId: req.user!.id,
      username: req.user!.username,
      action: 'EXPORT_GRADE_REPORT',
      resource: 'REPORTS',
      details: `Mengekspor laporan rekapitulasi nilai ujian format CSV (Filter Ujian: ${examId || 'Semua'}, Kelas: ${studentClass || 'Semua'})`,
      ipAddress: clientIp,
      userAgent: req.headers['user-agent'] || 'Unknown',
    });

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="rekap-nilai-cbt46-${Date.now()}.csv"`);
    return res.send(csvContent);
  } catch (err: any) {
    return res.status(400).json({ success: false, message: err.message || 'Gagal mengekspor laporan' });
  }
});

// 58b. GET /api/system-settings (Authenticated read) & PUT /api/system-settings (Admin only)
app.get('/api/system-settings', authenticateToken, (_req: AuthenticatedRequest, res: Response) => {
  return res.json({ success: true, settings: db.getSystemSettings() });
});

app.put('/api/system-settings', authenticateToken, requireRole('admin'), (req: AuthenticatedRequest, res: Response) => {
  const clientIp = getClientIp(req);
  try {
    const updated = db.updateSystemSettings(req.body || {}, req.user!.id);
    db.addAuditLog({
      userId: req.user!.id,
      username: req.user!.username,
      action: 'UPDATE_SYSTEM_SETTINGS',
      resource: 'SYSTEM_SETTINGS',
      resourceId: 'global',
      details: `Memperbarui pengaturan sistem sekolah (${updated.schoolName}, Tahun Ajaran ${updated.academicYear} ${updated.semester}, KKM ${updated.defaultPassingScore})`,
      ipAddress: clientIp,
      userAgent: req.headers['user-agent'] || 'Unknown',
    });
    return res.json({
      success: true,
      message: 'Pengaturan sistem CBT 46 berhasil disimpan',
      settings: updated,
    });
  } catch (err: any) {
    return res.status(400).json({ success: false, message: err.message || 'Gagal memperbarui pengaturan sistem' });
  }
});

// 58c. GET /api/announcements (Authenticated read scoped by role) & CRUD (Admin only)
app.get('/api/announcements', authenticateToken, (req: AuthenticatedRequest, res: Response) => {
  const announcements = db.getAnnouncements(req.user!.role);
  return res.json({ success: true, announcements });
});

app.post('/api/announcements', authenticateToken, requireRole('admin'), (req: AuthenticatedRequest, res: Response) => {
  const { title, content, category, targetAudience, isActive } = req.body || {};
  const clientIp = getClientIp(req);
  const user = db.findUserById(req.user!.id);

  try {
    const announcement = db.createAnnouncement(
      {
        title: String(title || ''),
        content: String(content || ''),
        category: category || 'pengumuman',
        targetAudience: targetAudience || 'all',
        isActive: isActive !== undefined ? Boolean(isActive) : true,
      },
      { id: req.user!.id, fullName: user?.fullName || req.user!.username }
    );

    db.addAuditLog({
      userId: req.user!.id,
      username: req.user!.username,
      action: 'CREATE_ANNOUNCEMENT',
      resource: 'ANNOUNCEMENT',
      resourceId: announcement.id,
      details: `Membuat pengumuman sekolah: ${announcement.title}`,
      ipAddress: clientIp,
      userAgent: req.headers['user-agent'] || 'Unknown',
    });

    return res.status(201).json({
      success: true,
      message: 'Pengumuman sekolah berhasil ditambahkan',
      announcement,
    });
  } catch (err: any) {
    return res.status(400).json({ success: false, message: err.message || 'Gagal menambahkan pengumuman' });
  }
});

app.put('/api/announcements/:id', authenticateToken, requireRole('admin'), (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  const { title, content, category, targetAudience, isActive } = req.body || {};
  const clientIp = getClientIp(req);

  try {
    const announcement = db.updateAnnouncement(id, {
      title: title !== undefined ? String(title) : undefined,
      content: content !== undefined ? String(content) : undefined,
      category,
      targetAudience,
      isActive: isActive !== undefined ? Boolean(isActive) : undefined,
    });
    if (!announcement) {
      return res.status(404).json({ success: false, message: 'Pengumuman tidak ditemukan' });
    }

    db.addAuditLog({
      userId: req.user!.id,
      username: req.user!.username,
      action: 'UPDATE_ANNOUNCEMENT',
      resource: 'ANNOUNCEMENT',
      resourceId: announcement.id,
      details: `Memperbarui pengumuman sekolah: ${announcement.title}`,
      ipAddress: clientIp,
      userAgent: req.headers['user-agent'] || 'Unknown',
    });

    return res.json({
      success: true,
      message: 'Pengumuman sekolah berhasil diperbarui',
      announcement,
    });
  } catch (err: any) {
    return res.status(400).json({ success: false, message: err.message || 'Gagal memperbarui pengumuman' });
  }
});

app.delete('/api/announcements/:id', authenticateToken, requireRole('admin'), (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  const clientIp = getClientIp(req);

  try {
    const existing = db.getAnnouncements('admin').find((a) => a.id === id);
    const deleted = db.deleteAnnouncement(id);
    if (!deleted) {
      return res.status(404).json({ success: false, message: 'Pengumuman tidak ditemukan' });
    }
    db.addAuditLog({
      userId: req.user!.id,
      username: req.user!.username,
      action: 'DELETE_ANNOUNCEMENT',
      resource: 'ANNOUNCEMENT',
      resourceId: id,
      details: `Menghapus pengumuman sekolah: ${existing ? existing.title : id}`,
      ipAddress: clientIp,
      userAgent: req.headers['user-agent'] || 'Unknown',
    });

    return res.json({
      success: true,
      message: 'Pengumuman sekolah berhasil dihapus',
    });
  } catch (err: any) {
    return res.status(400).json({ success: false, message: err.message || 'Gagal menghapus pengumuman' });
  }
});

// ==========================================
// ADMIN DATABASE BACKUP & RESTORE
// ==========================================

// 59. GET /api/admin/backups
app.get('/api/admin/backups', authenticateToken, requireRole('admin'), (_req: AuthenticatedRequest, res: Response) => {
  try {
    const backups = db.listDatabaseBackups();
    return res.json({ success: true, backups });
  } catch (err: any) {
    return res.status(500).json({ success: false, message: err.message || 'Gagal membaca daftar backup database' });
  }
});

// 60. POST /api/admin/backups (Create database snapshot backup)
app.post('/api/admin/backups', authenticateToken, requireRole('admin'), async (req: AuthenticatedRequest, res: Response) => {
  const clientIp = getClientIp(req);
  const label = typeof req.body?.label === 'string' ? req.body.label : 'manual';

  try {
    const backup = await db.createDatabaseBackup(label);
    db.addAuditLog({
      userId: req.user!.id,
      username: req.user!.username,
      action: 'CREATE_DATABASE_BACKUP',
      resource: 'SYSTEM_BACKUP',
      resourceId: backup.filename,
      details: `Membuat cadangan database: ${backup.filename} (${backup.sizeBytes} bytes)`,
      ipAddress: clientIp,
      userAgent: req.headers['user-agent'] || 'Unknown',
    });
    return res.status(201).json({
      success: true,
      message: `Backup database berhasil dibuat (${backup.filename})`,
      backup,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, message: err.message || 'Gagal membuat backup database' });
  }
});

// 61. GET /api/admin/backups/:filename/download
app.get('/api/admin/backups/:filename/download', authenticateToken, requireRole('admin'), (req: AuthenticatedRequest, res: Response) => {
  try {
    const filePath = db.resolveBackupDownloadPath(req.params.filename);
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ success: false, message: 'File backup tidak ditemukan' });
    }
    return res.download(filePath, path.basename(filePath));
  } catch (err: any) {
    return res.status(400).json({ success: false, message: err.message || 'Nama file backup tidak valid' });
  }
});

// 62. POST /api/admin/restore (Restore database from backup filename or uploaded base64 .json/.db buffer)
app.post(
  '/api/admin/restore',
  express.json({ limit: '25mb' }),
  authenticateToken,
  requireRole('admin'),
  async (req: AuthenticatedRequest, res: Response) => {
    const clientIp = getClientIp(req);
    const { filename, fileBase64 } = req.body || {};

    try {
      let outcome: { safetyBackup: string };
      let sourceLabel = '';

      if (typeof filename === 'string' && filename.trim()) {
        sourceLabel = filename.trim();
        outcome = await db.restoreDatabaseFromFilename(sourceLabel);
      } else if (typeof fileBase64 === 'string' && fileBase64.trim()) {
        const cleanBase64 = fileBase64.includes(',') ? fileBase64.split(',').pop()! : fileBase64;
        const buf = Buffer.from(cleanBase64, 'base64');
        sourceLabel = 'upload_manual.json';
        outcome = await db.restoreDatabaseFromBuffer(buf);
      } else {
        return res.status(400).json({
          success: false,
          message: 'Pilih file backup dari server atau unggah file backup (.json) untuk dipulihkan',
        });
      }

      db.addAuditLog({
        userId: req.user!.id,
        username: req.user!.username,
        action: 'RESTORE_DATABASE',
        resource: 'SYSTEM_BACKUP',
        resourceId: sourceLabel,
        details: `Memulihkan database dari "${sourceLabel}". Backup pengaman otomatis: ${outcome.safetyBackup}`,
        ipAddress: clientIp,
        userAgent: req.headers['user-agent'] || 'Unknown',
      });

      return res.json({
        success: true,
        message: 'Database berhasil dipulihkan dan diverifikasi integritasnya',
        safetyBackup: outcome.safetyBackup,
      });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message || 'Gagal memulihkan database' });
    }
  }
);

// ==========================================
// VITE DEV SERVER / STATIC SERVING
// ==========================================
async function startServer() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(Number(PORT), '0.0.0.0', () => {
    console.log(`[CBT 46 - SMK Negeri 46 Jakarta] running on http://0.0.0.0:${PORT}`);
  });
}

if (!process.env.VERCEL) {
  startServer();
}

export { app };
export default app;
