document.addEventListener('DOMContentLoaded', () => {
    const container = document.getElementById('courses-container');
    const search = document.getElementById('course-search');
    const render = async () => {
        container.textContent = 'Loading courses…';
        try {
            const response = await apiService.getCourses({search: search.value});
            if (!response?.success) throw new Error('Unable to load course catalog.');
            container.replaceChildren();
            if (!response.courses.length) { container.textContent = 'No courses found.'; return; }
            for (const course of response.courses) {
                const card = document.createElement('article');
                card.className = 'card card-body mb-3';
                const title = document.createElement('h3'); title.textContent = course.title;
                const description = document.createElement('p'); description.textContent = course.code + ' · ' + course.description;
                const button = document.createElement('button'); button.textContent = 'Enroll'; button.className = 'btn btn-primary';
                button.onclick = async () => {
                    if (!authService.isAuthenticated()) { location.href = 'login.html'; return; }
                    button.disabled = true;
                    try {
                        const result = await apiService.enrollCourse(course._id);
                        if (!result?.success) throw new Error(result?.message || 'Enrollment failed');
                        button.textContent = 'Enrolled';
                        studentPortal.showToast('Successfully enrolled!', 'success');
                    } catch (error) { studentPortal.showToast(error.message, 'error'); button.disabled = false; }
                };
                card.append(title, description, button); container.append(card);
            }
        } catch (error) { container.textContent = error.message; }
    };
    let timer;
    search.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(render, 250); });
    render();
});
