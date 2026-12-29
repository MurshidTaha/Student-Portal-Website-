document.addEventListener('DOMContentLoaded', async () => {
    if (!authService.isAuthenticated()) { location.href = 'login.html'; return; }
    const root = document.getElementById('academic-content');
    const mode = root.dataset.mode;
    const call = (endpoint, method='GET', body) => apiService.request('/academic/' + endpoint, { method, ...(body ? {body: JSON.stringify(body)} : {}) });
    const node = (tag, text) => { const el = document.createElement(tag); if (text != null) el.textContent = text; return el; };
    const status = node('p','Loading…'); status.setAttribute('role','status'); root.append(status);
    const card = (title, description) => {const el=node('article'); el.className='course-card'; el.append(node('h3',title),node('p',description)); root.append(el); return el;};
    const button = (label, action) => {const el=node('button', label); el.className='btn btn-primary'; el.onclick=async () => {el.disabled=true;try{await action();}catch(error){status.textContent=error.message;}finally{el.disabled=false;}};return el;};
    const requireSuccess = result => {if(!result?.success) throw new Error(result?.message || 'Request failed');return result;};
    try {
        if (mode === 'assignments' || mode === 'calendar') {
            const {assignments} = requireSuccess(await call('assignments'));
            for (const assignment of assignments) {
                const entry = card(assignment.title, (assignment.course?.title || 'Course') + ' · due ' + new Date(assignment.dueDate).toLocaleDateString() + ' · ' + assignment.totalMarks + ' marks');
                if (mode === 'calendar') continue;
                entry.append(node('p',assignment.description));
                if (authService.isStudent()) {
                    if (assignment.status === 'pending') {
                        const answer=node('textarea'); answer.placeholder='Write your answer'; answer.setAttribute('aria-label','Assignment answer'); answer.rows=4;
                        entry.append(answer,button('Submit answer', async()=>{requireSuccess(await call('assignments/'+assignment._id+'/submit','POST',{answer:answer.value})); location.reload();}));
                    } else entry.append(node('p','Status: '+assignment.status),node('p',assignment.submission?.answer || ''),node('p',assignment.submission?.feedback || ''));
                } else {
                    for (const submission of assignment.submissions || []) {
                        const row=node('div'); row.append(node('p',submission.answer || 'Submission'));
                        const marks=node('input'); marks.type='number'; marks.min=0; marks.max=assignment.totalMarks; marks.placeholder='Marks'; marks.value=submission.marks ?? '';
                        const feedback=node('input'); feedback.placeholder='Feedback'; feedback.value=submission.feedback || '';
                        row.append(marks,feedback,button('Save grade',async()=>{requireSuccess(await call('assignments/'+assignment._id+'/grade','POST',{student:submission.student,marks:marks.value,feedback:feedback.value}));status.textContent='Grade saved.';})); entry.append(row);
                    }
                }
            }
            if (mode === 'assignments' && !authService.isStudent()) {
                const courses=requireSuccess(await apiService.getUserProfile()).user.courses || [];
                const form=card('Create assignment','Select a course and set its requirements.');
                const select=node('select'); for(const course of courses){const option=node('option',course.title);option.value=course._id;select.append(option);}
                const title=node('input');title.placeholder='Title';const description=node('textarea');description.placeholder='Description';const due=node('input');due.type='date';const marks=node('input');marks.type='number';marks.min=1;marks.placeholder='Total marks';
                form.append(select,title,description,due,marks,button('Create assignment',async()=>{requireSuccess(await call('assignments','POST',{course:select.value,title:title.value,description:description.value,dueDate:due.value,totalMarks:Number(marks.value)}));location.reload();}));
            }
            status.textContent=assignments.length ? 'Records loaded.' : 'No assignments yet.';
        } else if (mode === 'grades') {
            const {grades}=requireSuccess(await call('grades'));
            for(const grade of grades) card(grade.assignment?.title || grade.course?.title || 'Grade',grade.marks+'/'+grade.totalMarks+' · '+grade.grade);
            status.textContent=grades.length?'Grades loaded.':'No grades yet.';
        } else if (mode === 'library') {
            const {resources}=requireSuccess(await call('resources'));
            for(const resource of resources){const entry=card(resource.title,resource.course);try{const url=new URL(resource.url);if(['http:','https:'].includes(url.protocol)){const link=node('a','Open resource');link.href=url.href;link.target='_blank';link.rel='noopener noreferrer';entry.append(link);}}catch{}}
            status.textContent=resources.length?'Resources loaded.':'No course resources yet.';
        }
    } catch(error){status.textContent=error.message;}
});
