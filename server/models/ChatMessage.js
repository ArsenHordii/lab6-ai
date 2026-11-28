import mongoose from 'mongoose'

// Повідомлення чату з AI-помічником. Історія кожного користувача окрема;
// повідомлення автоматично видаляються через 30 днів (мінімізація зберігання даних).
const chatMessageSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    role: { type: String, enum: ['user', 'model'], required: true },
    text: { type: String, required: true, maxlength: 12000 },
    usage: { input: Number, output: Number },
    ms: Number,
    model: String,
    createdAt: { type: Date, default: Date.now, expires: 60 * 60 * 24 * 30 },
  },
  { versionKey: false },
)
chatMessageSchema.index({ owner: 1, createdAt: -1 })

export default mongoose.model('ChatMessage', chatMessageSchema)
