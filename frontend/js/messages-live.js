document.addEventListener('DOMContentLoaded', async () => {
    if (!authService.isAuthenticated()) {
        location.href = 'login.html';
        return;
    }

    const root = document.getElementById('academic-content');
    const select = document.createElement('select');
    const history = document.createElement('div');
    const text = document.createElement('textarea');
    text.placeholder = 'Write a message';
    text.setAttribute('aria-label', 'Message');
    const send = document.createElement('button');
    send.textContent = 'Send';
    send.className = 'btn btn-primary';
    send.disabled = true;
    select.disabled = true;
    const status = document.createElement('p');
    status.setAttribute('role', 'status');
    root.append(select, history, text, send, status);

    async function load() {
        const recipient = select.value;
        history.replaceChildren();
        if (!recipient) return;
        const result = await apiService.request('/messages/' + recipient);
        if (!result?.success) throw new Error('Unable to load messages');
        if (select.value !== recipient) return;
        for (const message of result.messages) {
            const line = document.createElement('p');
            const own = String(message.sender) === String(authService.user.id || authService.user._id);
            line.textContent = (own ? 'You: ' : 'Contact: ') + message.text;
            history.append(line);
        }
    }

    select.onchange = async () => {
        status.textContent = '';
        try { await load(); }
        catch (error) { status.textContent = error.message; }
    };

    send.onclick = async () => {
        if (!select.value || !text.value.trim()) return;
        send.disabled = true;
        select.disabled = true;
        status.textContent = '';
        try {
            const result = await apiService.request('/messages/' + select.value, {
                method: 'POST', body: JSON.stringify({ text: text.value }),
            });
            if (!result?.success) throw new Error(result?.message || 'Unable to send message');
            text.value = '';
            await load();
        } catch (error) {
            status.textContent = error.message;
        } finally {
            send.disabled = false;
            select.disabled = false;
        }
    };

    try {
        const result = await apiService.request('/messages/contacts');
        if (!result?.success) throw new Error('Unable to load contacts');
        for (const contact of result.contacts) {
            const option = document.createElement('option');
            option.value = contact._id;
            option.textContent = contact.profile?.fullName || contact.username;
            select.append(option);
        }
        if (!result.contacts.length) {
            status.textContent = 'Enroll in a course to contact its instructor.';
            return;
        }
        await load();
        select.disabled = false;
        send.disabled = false;
    } catch (error) {
        status.textContent = error.message;
    }
});
