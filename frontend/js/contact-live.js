document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('contactForm');
    form.addEventListener('submit', async event => {
        event.preventDefault();
        const button = form.querySelector('button[type=submit]');
        button.disabled = true;
        try {
            const response = await fetch('http://localhost:5000/api/contact/submit', {
                method: 'POST', headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({name: form.elements.namedItem('name').value, email: form.elements.namedItem('email').value, message: form.elements.namedItem('subject').value + '\n' + form.elements.namedItem('message').value})
            });
            const result = await response.json();
            if (!response.ok) throw new Error(result.message || 'Unable to submit contact form');
            studentPortal.showToast('Message saved successfully.', 'success');
            form.reset();
        } catch (error) {
            studentPortal.showToast(error.message, 'error');
        } finally { button.disabled = false; }
    });
});
