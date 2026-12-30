const test = require('node:test');
const net = require('node:net');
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
  const received = [];
  const smtp = net.createServer(socket => {
    socket.setEncoding('utf8');
    socket.write('220 localhost test SMTP\r\n');
    let buffer = '', body = '', data = false;
    socket.on('data', chunk => {
      buffer += chunk;
      let end;
      while ((end = buffer.indexOf('\r\n')) !== -1) {
        const line = buffer.slice(0, end); buffer = buffer.slice(end + 2);
        if (data) {
          if (line === '.') { received.push(body); data = false; body = ''; socket.write('250 queued\r\n'); }
          else body += line + '\n';
        } else if (/^EHLO /i.test(line)) socket.write('250-localhost\r\n250 AUTH PLAIN\r\n');
        else if (/^AUTH PLAIN /i.test(line)) socket.write('235 authenticated\r\n');
        else if (line === 'DATA') { data = true; socket.write('354 enter data\r\n'); }
        else if (line === 'QUIT') socket.end('221 goodbye\r\n');
        else socket.write('250 OK\r\n');
      }
    });
  });
  try {
    await mongoose.connect(db.getUri());
    smtp.listen(0, '127.0.0.1');
    await new Promise(resolve => smtp.once('listening', resolve));
    Object.assign(process.env, { EMAIL_SMTP_HOST: '127.0.0.1', EMAIL_SMTP_PORT: String(smtp.address().port), EMAIL_USER: 'sender@example.invalid', EMAIL_PASS: 'synthetic', ADMIN_EMAIL: 'admin@example.invalid' });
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
    assert.equal(received.length, 2);
    assert.ok(received[0].includes('Synthetic database contact message'));
    assert.ok(received[1].includes('Thank you for contacting Student Portal'));
    const student = await call('/auth/register','POST',{username:'studenttest',email:'student@example.invalid',password:'TestPassword123',role:'admin'});
    assert.equal(student.status,201);
    assert.equal(student.data.user.role,'student');
    const avatarBytes = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR1sAAAAASUVORK5CYII=', 'base64');
    const avatarForm = new FormData();
    avatarForm.append('avatar', new Blob([avatarBytes], { type: 'image/png' }), 'avatar.png');
    const avatarUpload = await fetch(base + '/users/upload-avatar', {
      method: 'POST', headers: { Authorization: 'Bearer ' + student.data.token }, body: avatarForm,
    });
    assert.equal(avatarUpload.status, 200);
    const { fileUrl } = await avatarUpload.json();
    const avatarDownload = await fetch(new URL(fileUrl, base));
    assert.equal(avatarDownload.status, 200);
    assert.equal(avatarDownload.headers.get('content-type'), 'image/png');
    assert.deepEqual(Buffer.from(await avatarDownload.arrayBuffer()), avatarBytes);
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
    await User.create({ username: 'admin', email: 'admin@example.invalid', password: 'TestPassword123', role: 'admin' });
    const admin = await call('/auth/login', 'POST', { email: 'admin@example.invalid', password: 'TestPassword123' });
    assert.equal((await call('/courses/admin', 'GET', null, token)).status, 403);
    const adminCourses = await call('/courses/admin', 'GET', null, admin.data.token);
    assert.equal(adminCourses.status, 200);
    assert.equal(adminCourses.data.courses[0]._id, id);
    assert.equal((await call('/courses/stats', 'GET', null, admin.data.token)).data.stats.totalCourses, 1);
    assert.equal((await call('/courses/admin/' + id, 'GET', null, admin.data.token)).status, 200);
    assert.equal((await call('/courses/'+id+'/materials','GET',null,token)).status,403);
    assert.equal((await call('/courses/'+id+'/enroll','POST',{},token)).status,200);
    assert.equal((await call('/courses/'+id+'/enroll','POST',{},token)).status,400);
    assert.equal((await call('/courses/'+id+'/materials','GET',null,token)).status,200);
    assert.equal((await call('/courses/'+id)).data.course.enrolledStudents,undefined);
    const teacherToken = teacher.data.token;
    const teacherId = teacher.data.user.id || teacher.data.user._id;
    const studentId = student.data.user.id || student.data.user._id;
    assert.equal((await call('/users/profile','GET',null,teacherToken)).data.user.courses.length,1);
    const assignment = await call('/academic/assignments','POST',{course:id,title:'Essay',description:'Write an answer',dueDate:'2030-01-01',totalMarks:100},teacherToken);
    assert.equal(assignment.status,201);
    const aid=assignment.data.assignment._id;
    assert.equal((await call('/academic/assignments/'+aid+'/submit','POST',{answer:'My answer'},token)).status,200);
    assert.equal((await call('/academic/assignments/'+aid+'/submit','POST',{answer:'Duplicate'},token)).status,409);
    assert.equal((await call('/academic/assignments','GET',null,token)).data.assignments[0].submission.answer,'My answer');
    assert.equal((await call('/academic/assignments','GET',null,token)).data.assignments[0].submissions,undefined);
    assert.equal((await call('/academic/assignments/'+aid+'/grade','POST',{student:studentId,marks:85,feedback:'Good work'},teacherToken)).status,200);
    assert.equal((await call('/academic/grades','GET',null,token)).data.grades[0].grade,'B');
    assert.equal((await call('/academic/assignments/'+aid+'/grade','POST',{student:studentId,marks:0},teacherToken)).status,200);
    const grades=(await call('/academic/grades','GET',null,token)).data.grades;
    assert.equal(grades.length,1); assert.equal(grades[0].grade,'F');
    assert.equal((await call('/courses/'+id,'PUT',{materials:[{title:'Test resource',url:'https://example.invalid/resource'}]},teacherToken)).status,200);
    assert.equal((await call('/academic/resources','GET',null,token)).data.resources.length,1);
    assert.equal((await call('/messages/contacts','GET',null,token)).data.contacts.length,1);
    assert.equal((await call('/messages/'+teacherId,'POST',{text:'Question'},token)).status,201);
    assert.equal((await call('/messages/'+studentId,'POST',{text:'Reply'},teacherToken)).status,201);
    assert.equal((await call('/messages/'+teacherId,'GET',null,token)).data.messages.length,2);
    const outsider=await call('/auth/register','POST',{username:'outsider',email:'outside@example.invalid',password:'TestPassword123'});
    assert.equal((await call('/academic/assignments/'+aid+'/submit','POST',{answer:'Unauthorized'},outsider.data.token)).status,404);
    assert.equal((await call('/academic/grades','GET',null,outsider.data.token)).data.grades.length,0);
    assert.equal((await call('/messages/'+teacherId,'POST',{text:'Unauthorized'},outsider.data.token)).status,403);
  } finally {
    if (server) await new Promise(resolve => server.close(resolve));
    if (smtp.listening) await new Promise(resolve => smtp.close(resolve));
    await mongoose.disconnect();
    await db.stop();
  }
});
