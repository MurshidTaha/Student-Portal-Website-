const express = require('express');
const router = express.Router();
const Course = require('../models/Course');
const User = require('../models/User');
const { auth, authorize } = require('../middleware/auth');

function courseFields(body) {
  const fields = ['code', 'title', 'description', 'department', 'semester', 'credits', 'schedule', 'materials', 'isActive'];
  return Object.fromEntries(fields.filter(key => Object.hasOwn(body, key)).map(key => [key, body[key]]));
}

router.get('/stats', auth, authorize('admin'), async (req, res, next) => {
  try {
  const courses = await Course.find().select('isActive enrolledStudents');
  const totalEnrollments = courses.reduce((sum, course) => sum + course.enrolledStudents.length, 0);
  res.json({ success: true, stats: {
    totalCourses: courses.length,
    activeCourses: courses.filter(course => course.isActive).length,
    totalEnrollments,
    avgStudentsPerCourse: courses.length ? Math.round(totalEnrollments / courses.length) : 0,
  } });
  } catch (error) { next(error); }
});

router.get('/admin', auth, authorize('admin'), async (req, res, next) => {
  try {
  const query = {};
  if (typeof req.query.search === 'string' && req.query.search.trim()) {
    const search = req.query.search.slice(0, 100).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    query.$or = ['code', 'title', 'department'].map(key => ({ [key]: { $regex: search, $options: 'i' } }));
  }
  const page = Math.max(1, Math.min(1000, Number.parseInt(req.query.page, 10) || 1));
  const total = await Course.countDocuments(query);
  const courses = await Course.find(query).populate('instructor', 'username profile.fullName').sort({ code: 1 }).skip((page - 1) * 10).limit(10);
  res.json({ success: true, courses, pagination: { page, pages: Math.ceil(total / 10), total } });
  } catch (error) { next(error); }
});

router.get('/admin/:id', auth, authorize('admin'), async (req, res) => {
  try {
    const course = await Course.findById(req.params.id).populate('instructor', 'username profile.fullName');
    if (!course) return res.status(404).json({ success: false, message: 'Course not found' });
    res.json({ success: true, course });
  } catch { res.status(400).json({ success: false, message: 'Invalid course ID' }); }
});

router.get('/', async (req, res) => {
  try {
    const { department, semester, search } = req.query;
    const query = { isActive: true };
    if (typeof department === 'string') query.department = department;
    if (typeof semester === 'string') query.semester = Number(semester);
    if (typeof search === 'string' && search.trim()) {
      const literal = search.slice(0, 100).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      query.$or = ['title', 'code', 'description'].map(key => ({ [key]: { $regex: literal, $options: 'i' } }));
    }
    const courses = await Course.find(query).populate('instructor', 'username profile.fullName').select('-materials -assignments -enrolledStudents');
    res.json({ success: true, courses });
  } catch (error) {
    res.status(400).json({ success: false, message: 'Invalid course search' });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const course = await Course.findOne({ _id: req.params.id, isActive: true }).populate('instructor', 'username profile.fullName').select('-materials -assignments -enrolledStudents');
    if (!course) return res.status(404).json({ success: false, message: 'Course not found' });
    res.json({ success: true, course });
  } catch (error) {
    res.status(400).json({ success: false, message: 'Invalid course ID' });
  }
});

router.post('/:id/enroll', auth, authorize('student'), async (req, res) => {
  try {
    const course = await Course.findOneAndUpdate({ _id: req.params.id, isActive: true, enrolledStudents: { $ne: req.user._id } }, { $addToSet: { enrolledStudents: req.user._id } }, { new: true });
    if (!course) {
      const exists = await Course.exists({ _id: req.params.id, isActive: true });
      return res.status(exists ? 400 : 404).json({ success: false, message: exists ? 'Already enrolled in this course' : 'Course not found' });
    }
    res.json({ success: true, message: 'Successfully enrolled in course' });
  } catch (error) {
    res.status(400).json({ success: false, message: 'Invalid enrollment request' });
  }
});

router.get('/:id/materials', auth, async (req, res) => {
  try {
    const course = await Course.findById(req.params.id).select('materials enrolledStudents instructor isActive');
    if (!course || !course.isActive) return res.status(404).json({ success: false, message: 'Course not found' });
    const userId = String(req.user._id);
    if (req.user.role !== 'admin' && String(course.instructor) !== userId && !course.enrolledStudents.some(id => String(id) === userId)) {
      return res.status(403).json({ success: false, message: 'Not authorized to access course materials' });
    }
    res.json({ success: true, materials: course.materials });
  } catch (error) {
    res.status(400).json({ success: false, message: 'Invalid course ID' });
  }
});

router.post('/', auth, authorize('admin', 'teacher'), async (req, res) => {
  try {
    const instructor = req.user.role === 'admin' && req.body.instructor ? req.body.instructor : req.user._id;
    if (String(instructor) !== String(req.user._id) && !await User.exists({ _id: instructor, role: 'teacher', isActive: true })) {
      return res.status(400).json({ success: false, message: 'Choose an active instructor' });
    }
    const course = await Course.create({ ...courseFields(req.body), instructor });
    res.status(201).json({ success: true, course });
  } catch (error) {
    res.status(400).json({ success: false, message: 'Invalid course data' });
  }
});

router.put('/:id', auth, authorize('admin', 'teacher'), async (req, res) => {
  try {
    const filter = { _id: req.params.id };
    if (req.user.role !== 'admin') filter.instructor = req.user._id;
    const fields = courseFields(req.body);
    if (req.user.role === 'admin' && req.body.instructor) {
      if (!await User.exists({ _id: req.body.instructor, role: 'teacher', isActive: true })) return res.status(400).json({ success: false, message: 'Choose an active instructor' });
      fields.instructor = req.body.instructor;
    }
    const course = await Course.findOneAndUpdate(filter, { $set: fields }, { new: true, runValidators: true });
    if (!course) return res.status(404).json({ success: false, message: 'Course not found or not owned by you' });
    res.json({ success: true, course });
  } catch (error) {
    res.status(400).json({ success: false, message: 'Invalid course data' });
  }
});

module.exports = router;
