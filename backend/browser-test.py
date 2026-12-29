from playwright.sync_api import sync_playwright
from uuid import uuid4

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe', headless=True)
    page = browser.new_page(viewport={'width': 1440, 'height': 900})
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto('http://localhost:3000/pages/register.html', wait_until='domcontentloaded')
    identifier = uuid4().hex[:8]
    email = identifier + '@example.invalid'
    fields = {'username':'browser'+identifier,'fullName':'Browser Student','email':email,'studentId':'SYNTH-'+identifier,'password':'TestPassword123','confirmPassword':'TestPassword123'}
    for field, value in fields.items():
        page.locator('#'+field).fill(value)
    form = page.locator('#registerForm')
    for checkbox in form.locator('input[type=checkbox]').all():
        checkbox.check()
    form.locator('button[type=submit]').click()
    page.wait_for_url('**/dashboard.html', timeout=25000)
    page.get_by_text('Academic records loaded.').wait_for(timeout=10000)
    assert page.locator('#enrolled-courses').inner_text() == '0'
    page.goto('http://localhost:3000/pages/courses.html', wait_until='domcontentloaded')
    page.get_by_text('Synthetic Database Course', exact=True).wait_for(timeout=10000)
    page.get_by_role('button', name='Enroll', exact=True).click()
    page.get_by_role('button', name='Enrolled', exact=True).wait_for(timeout=10000)
    page.goto('http://localhost:3000/pages/dashboard.html', wait_until='domcontentloaded')
    page.get_by_text('Academic records loaded.').wait_for(timeout=10000)
    assert page.locator('#enrolled-courses').inner_text() == '1'
    page.goto('http://localhost:3000/pages/contact.html', wait_until='domcontentloaded')
    for field,value in {'name':'Browser Student','email':'browser@example.invalid','subject':'Local test','message':'Synthetic browser contact submission'}.items():
        page.locator('#'+field).fill(value)
    page.locator('#contactForm button[type=submit]').click()
    page.get_by_text('Message saved successfully.').wait_for(timeout=10000)
    page.goto('http://localhost:3000/pages/assignments.html', wait_until='domcontentloaded')
    page.get_by_text('Synthetic Assignment', exact=True).wait_for(timeout=10000)
    page.get_by_label('Assignment answer').fill('Browser test answer')
    page.get_by_role('button', name='Submit answer').click()
    page.get_by_text('Status: submitted').wait_for(timeout=10000)
    page.goto('http://localhost:3000/pages/messages.html', wait_until='domcontentloaded')
    page.locator('#academic-content select option').first.wait_for(state='attached')
    page.get_by_label('Message').fill('Browser message')
    page.get_by_role('button',name='Send',exact=True).click()
    page.get_by_text('You: Browser message').wait_for(timeout=10000)
    page.goto('http://localhost:3000/pages/profile.html', wait_until='domcontentloaded')
    page.wait_for_function("document.querySelector('input[name=fullName]')?.value === 'Browser Student'")
    page.locator('input[name=fullName]').fill('Updated Browser Student')
    page.get_by_role('button',name='Save profile').click()
    page.get_by_text('Profile saved.').wait_for(timeout=10000)
    for mode, label in [('calendar','Synthetic Assignment'),('grades','No grades yet.'),('library','No course resources yet.')]:
        page.goto('http://localhost:3000/pages/'+mode+'.html',wait_until='domcontentloaded')
        page.get_by_text(label,exact=True).wait_for(timeout=10000)
    page.evaluate('localStorage.clear()')
    page.goto('http://localhost:3000/pages/login.html', wait_until='domcontentloaded')
    page.locator('#email').fill(email); page.locator('#password').fill('TestPassword123')
    page.locator('#loginForm button[type=submit]').click()
    page.wait_for_url('**/dashboard.html', timeout=25000)
    page.get_by_text('Academic records loaded.').wait_for(timeout=10000)
    assert page.locator('#enrolled-courses').inner_text() == '1'
    assert not errors, errors
    print('Real browser registration, enrollment, dashboard persistence, contact and login passed. No page errors.')
    browser.close()
