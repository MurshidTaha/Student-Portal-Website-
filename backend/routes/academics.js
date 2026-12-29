const router = require('express').Router();
const Course = require('../models/Course');
const Assignment = require('../models/Assignment');
const Grade = require('../models/Grade');
const { auth, authorize } = require('../middleware/auth');

router.use(auth);
const courseScope = user => user.role === 'admin' ? {} : user.role === 'teacher' ? { instructor: user._id } : { enrolledStudents: user._id };
const activeCourses = user => Course.find({ ...courseScope(user), isActive: true });
const safe = handler => async (req, res) => {
  try { await handler(req, res); }
  catch (error) { res.status(400).json({ success: false, message: 'Invalid academic request' }); }
};

router.get('/assignments', safe(async (req, res) => {
  const courses = await activeCourses(req.user).select('_id');
  const rows = await Assignment.find({ course: { $in: courses.map(course => course._id) }, isActive: true }).populate('course', 'title code').sort({ dueDate: 1 });
  const assignments = rows.map(row => {
    const data = row.toObject();
    if (req.user.role === 'student') {
      const submission = data.submissions.find(item => String(item.student) === String(req.user._id));
      delete data.submissions;
      data.status = submission?.status || 'pending';
      data.submission = submission || null;
    }
    return data;
  });
  res.json({ success: true, assignments });
}));

router.post('/assignments', authorize('teacher', 'admin'), safe(async (req, res) => {
  const { course, title, description, dueDate, totalMarks } = req.body;
  const owned = await Course.findOne({ _id: course, ...courseScope(req.user), isActive: true });
  if (!owned) return res.status(404).json({ success: false, message: 'Course unavailable' });
  const assignment = await Assignment.create({ course, title, description, dueDate, totalMarks, instructor: req.user._id });
  res.status(201).json({ success: true, assignment });
}));

router.post('/assignments/:id/submit', authorize('student'), safe(async (req, res) => {
  const answer = typeof req.body.answer === 'string' ? req.body.answer.trim() : '';
  if (!answer || answer.length > 20000) return res.status(400).json({ success: false, message: 'Enter an answer of up to 20,000 characters' });
  const courses = await activeCourses(req.user).select('_id');
  const assignment = await Assignment.findOne({ _id: req.params.id, course: { $in: courses.map(course => course._id) }, isActive: true });
  if (!assignment) return res.status(404).json({ success: false, message: 'Assignment unavailable' });
  const submitted = await Assignment.updateOne({ _id: assignment._id, 'submissions.student': { $ne: req.user._id } }, { $push: { submissions: { student: req.user._id, answer, status: assignment.dueDate < new Date() ? 'late' : 'submitted' } } });
  if (!submitted.modifiedCount) return res.status(409).json({ success: false, message: 'Assignment already submitted' });
  res.json({ success: true });
}));

router.post('/assignments/:id/grade', authorize('teacher', 'admin'), safe(async (req, res) => {
  const courses = await activeCourses(req.user).select('_id');
  const assignment = await Assignment.findOne({ _id: req.params.id, course: { $in: courses.map(course => course._id) } });
  if (!assignment) return res.status(404).json({ success: false, message: 'Assignment unavailable' });
  const submission = assignment.submissions.find(item => String(item.student) === String(req.body.student));
  const marks = Number(req.body.marks);
  if (!submission || req.body.marks === '' || req.body.marks == null || !Number.isFinite(marks) || marks < 0 || marks > assignment.totalMarks || assignment.totalMarks <= 0) return res.status(400).json({ success: false, message: 'Invalid marks or submission' });
  const percentage = marks / assignment.totalMarks * 100;
  const grade = Grade.letterForPercentage(percentage);
  const record = await Grade.findOneAndUpdate({ student: submission.student, assignment: assignment._id }, { $set: { course: assignment.course, marks, totalMarks: assignment.totalMarks, percentage, grade, gradedBy: req.user._id, remarks: String(req.body.feedback || '').slice(0, 2000) } }, { new: true, upsert: true, runValidators: true });
  await Assignment.updateOne({ _id: assignment._id, 'submissions.student': submission.student }, { $set: { 'submissions.$.marks': marks, 'submissions.$.feedback': record.remarks, 'submissions.$.status': 'graded' } });
  res.json({ success: true, grade: record });
}));

router.get('/grades', safe(async (req, res) => {
  const courses = await activeCourses(req.user).select('_id');
  const filter = req.user.role === 'student' ? { student: req.user._id } : { course: { $in: courses.map(course => course._id) } };
  const grades = await Grade.find(filter).populate('course', 'title code').populate('assignment', 'title').sort({ createdAt: -1 });
  res.json({ success: true, grades });
}));

router.get('/resources', safe(async (req, res) => {
  const courses = await activeCourses(req.user).select('title materials');
  const resources = courses.flatMap(course => course.materials.map(material => ({ ...material.toObject(), course: course.title })));
  res.json({ success: true, resources });
}));

module.exports = router;
