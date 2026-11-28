import mongoose from 'mongoose'

// Користувач. Пароль ніколи не зберігається у відкритому вигляді — лише bcrypt-хеш.
const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 60 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
    passwordHash: { type: String, required: true, select: false }, // за замовчуванням не вибирається з бази
    group: { type: String, trim: true, maxlength: 20, default: '' },
    about: { type: String, trim: true, maxlength: 500, default: '' },
    role: { type: String, enum: ['student', 'admin'], default: 'student' },
    lastLoginAt: Date,
  },
  {
    timestamps: true,
    versionKey: false,
    // при перетворенні в JSON прибираємо службові й секретні поля
    toJSON: {
      transform: (_doc, ret) => {
        delete ret.passwordHash
        return ret
      },
    },
  },
)

export default mongoose.model('User', userSchema)
