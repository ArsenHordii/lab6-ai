import mongoose from 'mongoose'
import { config, describeConfig } from './config.js'
import { log } from './middleware/logger.js'
import app from './app.js'

log('info', 'Конфігурація завантажена', describeConfig())

const t0 = Date.now()
await mongoose.connect(config.mongoUrl, { serverSelectionTimeoutMS: 10000, maxPoolSize: 10 })
await mongoose.syncIndexes()
log('info', `MongoDB підключено: ${mongoose.connection.host}/${mongoose.connection.name} за ${Date.now() - t0} мс`)

const server = app.listen(config.port, () => {
  log('info', `Study Tracker (${config.env}, версія ${config.version}) слухає порт ${config.port}`, { url: config.publicUrl })
})

mongoose.connection.on('disconnected', () => log('error', 'Втрачено зʼєднання з MongoDB'))
mongoose.connection.on('reconnected', () => log('info', 'Зʼєднання з MongoDB відновлено'))

// Коректне завершення: Render надсилає SIGTERM перед зупинкою екземпляра (наприклад, під час нового деплою)
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    log('info', `Отримано ${signal}, завершення роботи`)
    server.close(async () => {
      await mongoose.disconnect()
      process.exit(0)
    })
    setTimeout(() => process.exit(1), 10000).unref()
  })
}
