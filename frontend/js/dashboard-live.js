document.addEventListener('DOMContentLoaded', async () => {
    if (!authService.isAuthenticated()) { location.href = 'login.html'; return; }
    const status = document.getElementById('dashboard-status');
    function list(id, items, label) {
        const element = document.getElementById(id);
        element.replaceChildren();
        for (const item of items.length ? items : [null]) {
            const row = document.createElement('li');
            row.textContent = item ? label(item) : 'No records yet.';
            element.append(row);
        }
    }
    try {
        const result = await apiService.getUserProfile();
        if (!result?.success) throw new Error('Unable to load academic records.');
        const {user} = result;
        const courses = user.courses || [], assignments = user.upcomingAssignments || [], grades = user.recentGrades || [];
        document.querySelectorAll('.user-name').forEach(element => { element.textContent = user.profile?.fullName || user.username; });
        document.getElementById('enrolled-courses').textContent = courses.length;
        document.getElementById('pending-assignments').textContent = assignments.length;
        const valid = grades.filter(grade => grade.totalMarks > 0);
        document.getElementById('average-grade').textContent = valid.length ? Math.round(valid.reduce((sum, grade) => sum + grade.marks / grade.totalMarks * 100, 0) / valid.length) + '%' : '—';
        list('my-courses', courses, course => course.code + ' · ' + course.title);
        list('my-assignments', assignments, assignment => assignment.title + ' · ' + new Date(assignment.dueDate).toLocaleDateString());
        list('my-grades', grades, grade => (grade.course?.title || 'Course') + ' · ' + grade.grade);
        status.textContent = 'Academic records loaded.';
    } catch (error) { status.textContent = error.message; }
});
