import session from 'express-session'
import MongoStore from 'connect-mongo'
import mongoose from 'mongoose'
import { config } from './config.js'

// Серверні сесії: у браузері зберігається лише випадковий ідентифікатор сесії (cookie "sid"),
// а самі дані сесії (userId, CSRF-токен) — у колекції sessions у MongoDB.
export const sessionMiddleware = session({
  name: 'sid',
  secret: config.sessionSecret, // підпис cookie — підробити ідентифікатор неможливо
  resave: false,
  saveUninitialized: false, // не створювати сесію, поки в неї нічого не записано
  rolling: true, // термін дії продовжується при кожному запиті
  store: MongoStore.create({
    // використовуємо те саме підключення, що й Mongoose (один пул зʼєднань до бази)
    clientPromise: mongoose.connection.asPromise().then((c) => c.getClient()),
    collectionName: 'sessions',
    ttl: config.sessionTtlHours * 3600, // MongoDB сама видалить прострочені сесії (TTL-індекс)
    stringify: false,
  }),
  cookie: {
    httpOnly: true, // недоступна з JavaScript (захист від крадіжки через XSS)
    sameSite: 'lax', // не надсилається з POST-запитами зі сторонніх сайтів (CSRF)
    secure: config.isProd, // лише через HTTPS у production
    maxAge: config.sessionTtlHours * 3600 * 1000,
  },
})

// Promise-обгортки над методами сесії
export const regenerate = (req) => new Promise((ok, fail) => req.session.regenerate((e) => (e ? fail(e) : ok())))
export const save = (req) => new Promise((ok, fail) => req.session.save((e) => (e ? fail(e) : ok())))
export const destroy = (req) => new Promise((ok, fail) => req.session.destroy((e) => (e ? fail(e) : ok())))
