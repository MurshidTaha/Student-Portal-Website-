const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { createApp } = require('./server');
const User = require('./models/User');
const Contact = require('./models/Contact');
test('registration, profile protection, course authorization and enrollment', async () => {
  process.env.JWT_SECRET = 'synthetic-test-secret-at-least-32-characters';
  delete process.env.EMAIL_USER; delete process.env.EMAIL_PASS; delete process.env.ADMIN_EMAIL;
  const db = await MongoMemoryServer.create();
  let server;
  try {
    await mongoose.connect(db.getUri());
    server = createApp().listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    const base = 'http://127.0.0.1:' + server.address().port + '/api';
    const call = async (path, method='GET', body, token) => {
      const response = await fetch(base + path, {method, headers: {'Content-Type':'application/json', ...(token ? {Authorization:'Bearer '+token} : {})}, ...(body ? {body:JSON.stringify(body)} : {})});
      return {status: response.status, data: await response.json()};
    };
    const contact = await call('/contact/submit','POST',{name:'Test Student',email:'contact@example.invalid',message:'Synthetic database contact message'});
    assert.equal(contact.status,201);
    assert.equal(await Contact.countDocuments({email:'contact@example.invalid'}),1);
    const student = await call('/auth/register','POST',{username:'studenttest',email:'student@example.invalid',password:'TestPassword123',role:'admin'});
    assert.equal(student.status,201);
    assert.equal(student.data.user.role,'student');
    const token = student.data.token;
    const profile = await call('/auth/profile','GET',null,token);
    assert.equal(profile.status,200);
    assert.equal(profile.data.user.password,undefined);
    assert.equal((await call('/users/all','GET',null,token)).status,403);
    const updated = await call('/auth/profile','PUT',{role:'admin',profile:{fullName:'Test Student'}},token);
    assert.equal(updated.data.user.role,'student');
    await User.create({username:'teacher',email:'teacher@example.invalid',password:'TestPassword123',role:'teacher'});
    const teacher = await call('/auth/login','POST',{email:'teacher@example.invalid',password:'TestPassword123'});
    assert.equal(teacher.status,200);
    const course = await call('/courses','POST',{code:'CS101',title:'Testing',description:'Synthetic course',department:'CS',semester:1,credits:3},teacher.data.token);
    assert.equal(course.status,201);
    const id = course.data.course._id;
    assert.equal((await call('/courses/'+id+'/materials','GET',null,token)).status,403);
    assert.equal((await call('/courses/'+id+'/enroll','POST',{},token)).status,200);
    assert.equal((await call('/courses/'+id+'/enroll','POST',{},token)).status,400);
    assert.equal((await call('/courses/'+id+'/materials','GET',null,token)).status,200);
    assert.equal((await call('/courses/'+id)).data.course.enrolledStudents,undefined);
  } finally {
    if (server) await new Promise(resolve => server.close(resolve));
    await mongoose.disconnect();
    await db.stop();
  }
});
