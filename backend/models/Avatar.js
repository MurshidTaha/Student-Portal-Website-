const mongoose = require('mongoose');

const avatarSchema = new mongoose.Schema({
  _id: String,
  data: { type: Buffer, required: true },
  contentType: { type: String, required: true },
});

module.exports = mongoose.model('Avatar', avatarSchema);
