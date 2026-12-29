const mongoose = require('mongoose');
const router = require('express').Router();
const Course = require('../models/Course');
const User = require('../models/User');
const { auth } = require('../middleware/auth');

const Message = mongoose.model('PortalMessage', new mongoose.Schema({
  sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  recipient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  text: { type: String, required: true, maxlength: 4000 }
}, { timestamps: true }));

router.use(auth);
async function contacts(user) {
  const owner = user.role === 'teacher';
  const courses = await Course.find(owner ? { instructor: user._id, isActive: true } : { enrolledStudents: user._id, isActive: true }).select('instructor enrolledStudents');
  const ids = courses.flatMap(course => owner ? course.enrolledStudents : [course.instructor]);
  return User.find({ _id: { $in: ids }, isActive: true }).select('username profile.fullName');
}
const safe = handler => async (req, res) => {
  try { await handler(req, res); }
  catch { res.status(400).json({ success: false, message: 'Invalid messaging request' }); }
};
router.get('/contacts', safe(async (req,res) => res.json({ success: true, contacts: await contacts(req.user) })));
router.get('/:id', safe(async (req,res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({success:false});
  const messages = await Message.find({$or:[{sender:req.user._id,recipient:req.params.id},{sender:req.params.id,recipient:req.user._id}]}).sort({createdAt:-1}).limit(200);
  res.json({success:true,messages:messages.reverse()});
}));
router.post('/:id', safe(async (req,res) => {
  const text = typeof req.body.text === 'string' ? req.body.text.trim() : '';
  if (!text || text.length > 4000) return res.status(400).json({success:false,message:'Enter a message of up to 4,000 characters'});
  if (!(await contacts(req.user)).some(user => String(user._id) === req.params.id)) return res.status(403).json({success:false,message:'Recipient is outside your courses'});
  const message = await Message.create({sender:req.user._id,recipient:req.params.id,text});
  res.status(201).json({success:true,message});
}));
module.exports = router;
