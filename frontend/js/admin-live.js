document.addEventListener('DOMContentLoaded', async () => {
    if (!authService.isAuthenticated() || !authService.isAdmin()) {
        location.href = '../login.html';
        return;
    }
    const status = document.getElementById('admin-status');
    const table = document.querySelector('#users-table tbody');
    try {
        if (!table) {
            const [users, courses] = await Promise.all([
                apiService.request('/users/all?limit=1'), apiService.request('/courses/stats'),
            ]);
            document.getElementById('total-users').textContent = users.pagination.total;
            document.getElementById('total-courses').textContent = courses.stats.totalCourses;
            document.getElementById('active-courses').textContent = courses.stats.activeCourses;
            status.textContent = 'Records loaded.';
            return;
        }

        let page = 1;
        const previous = document.getElementById('previous-users');
        const next = document.getElementById('next-users');
        async function load() {
            previous.disabled = next.disabled = true;
            try {
                const result = await apiService.request('/users/all?page=' + page);
                table.replaceChildren();
                for (const user of result.users) {
                    const row = document.createElement('tr');
                    for (const value of [user.profile?.fullName || user.username, user.email, user.role]) {
                        const cell = document.createElement('td');
                        cell.textContent = value;
                        row.append(cell);
                    }
                    table.append(row);
                }
                previous.disabled = page <= 1;
                next.disabled = page >= result.pagination.pages;
                status.textContent = `${result.pagination.total} users · page ${page}`;
            } catch (error) { status.textContent = error.message; }
        }
        previous.onclick = () => { page--; void load(); };
        next.onclick = () => { page++; void load(); };
        await load();
    } catch (error) { status.textContent = error.message; }
});
