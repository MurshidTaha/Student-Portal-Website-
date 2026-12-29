const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const User = require('./models/User');
const Contact = require('./models/Contact');
const { createApp } = require('./server');

test('HTTP validation, registration role and profile authorization', async () => {
  process.env.JWT_SECRET = 'synthetic-test-secret-at-least-32-characters';
  let saved;
  let contact;
  delete process.env.EMAIL_USER;
  delete process.env.EMAIL_PASS;
  delete process.env.ADMIN_EMAIL;
  const originalContactSave = Contact.prototype.save;
  Contact.prototype.save = async function () { contact = this; return this; };
  const originalFind = User.findOne;
  const originalSave = User.prototype.save;
  User.findOne = async query => query._id ? saved : null;
  User.prototype.save = async function () { saved = this; return this; };
  const server = createApp().listen(0, '127.0.0.1');
  try {
    await new Promise(resolve => server.once('listening', resolve));
    const base = 'http://127.0.0.1:' + server.address().port;
    const call = async (path, method='GET', body, token) => {
      const response = await fetch(base+path, {method, headers:{'Content-Type':'application/json', ...(token ? {Authorization:'Bearer '+token} : {})}, ...(body ? {body:JSON.stringify(body)} : {})});
      return {status:response.status, data:await response.json()};
    };
    assert.equal((await call('/api/health')).status,200);
    assert.equal((await call('/api/contact/submit','POST',{name:'Synthetic Student',email:'student@example.invalid',message:'Synthetic contact form message'})).status,201);
    assert.equal(contact.message,'Synthetic contact form message');
    assert.equal((await call('/api/auth/profile')).status,401);
    assert.equal((await call('/api/auth/register','POST',{})).status,400);
    const registered = await call('/api/auth/register','POST',{username:'studenttest',email:'student@example.invalid',password:'TestPassword123',role:'admin'});
    assert.equal(registered.status,201);
    assert.equal(registered.data.user.role,'student');
    const token = registered.data.token;
    assert.equal(jwt.verify(token,process.env.JWT_SECRET).userId,String(saved._id));
    const profile = await call('/api/auth/profile','GET',null,token);
    assert.equal(profile.status,200);
    assert.equal(profile.data.user.password,undefined);
    assert.equal((await call('/api/users/all','GET',null,token)).status,403);
    assert.equal((await call('/api/courses','POST',{},token)).status,403);
    const updated=await call('/api/auth/profile','PUT',{role:'admin',profile:{fullName:'Test Student'}},token);
    assert.equal(updated.data.user.role,'student');
    assert.equal(updated.data.user.profile.fullName,'Test Student');
  } finally {
    Contact.prototype.save=originalContactSave;
    User.findOne=originalFind;
    User.prototype.save=originalSave;
    await new Promise(resolve=>server.close(resolve));
  }
});
