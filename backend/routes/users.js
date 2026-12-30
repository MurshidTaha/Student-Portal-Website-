const express = require('express');
const multer = require('multer');
const { randomUUID } = require('crypto');
const Avatar = require('../models/Avatar');
const { getProfile, getAllUsers } = require('../controllers/userController');
const { updateProfile } = require('../controllers/authController');
const { auth, authorize } = require('../middleware/auth');

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024, files: 1 } });

router.get('/profile', auth, getProfile);
router.put('/profile', auth, updateProfile);
router.get('/all', auth, authorize('admin'), getAllUsers);

function imageExtension(buffer) {
  if (buffer.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) return 'png';
  if (buffer.subarray(0, 3).equals(Buffer.from([255,216,255]))) return 'jpg';
  if (['GIF87a', 'GIF89a'].includes(buffer.subarray(0, 6).toString('ascii'))) return 'gif';
  return null;
}

router.post('/upload-avatar', auth, upload.single('avatar'), async (req, res, next) => {
  const extension = req.file && imageExtension(req.file.buffer);
  if (!extension) return res.status(400).json({ success: false, message: 'Choose a PNG, JPEG or GIF image' });
  const filename = `${randomUUID()}.${extension}`;
  const contentType = { png: 'image/png', jpg: 'image/jpeg', gif: 'image/gif' }[extension];
  let written = false;
  try {
    await Avatar.create({ _id: filename, data: req.file.buffer, contentType });
    written = true;
    const previous = req.user.profile.avatar;
    req.user.profile.avatar = `/uploads/avatars/${filename}`;
    await req.user.save();
    if (previous && previous.startsWith('/uploads/avatars/')) {
      await Avatar.deleteOne({ _id: previous.split('/').pop() }).catch(() => {});
    }
    return res.json({ success: true, fileUrl: req.user.profile.avatar });
  } catch (error) {
    if (written) await Avatar.deleteOne({ _id: filename }).catch(() => {});
    return next(error);
  }
});

module.exports = router;
