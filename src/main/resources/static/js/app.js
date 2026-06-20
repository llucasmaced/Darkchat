(() => {
    'use strict';

    const elements = {
        status: document.querySelector('#connectionStatus'),
        statusText: document.querySelector('#connectionText'),
        messages: document.querySelector('#messages'),
        emptyState: document.querySelector('#emptyState'),
        form: document.querySelector('#messageForm'),
        input: document.querySelector('#messageInput'),
        send: document.querySelector('#sendButton'),
        currentUser: document.querySelector('#currentUser'),
        changeName: document.querySelector('#changeNameButton'),
        nameDialog: document.querySelector('#nameDialog'),
        nameForm: document.querySelector('#nameForm'),
        nameInput: document.querySelector('#nameInput'),
        toast: document.querySelector('#toast')
    };

    let socket;
    let connected = false;
    let reconnectTimer;
    let toastTimer;
    let username = localStorage.getItem('darkchat.username') || '';

    const setStatus = (state, text) => {
        elements.status.dataset.state = state;
        elements.statusText.textContent = text;
        elements.send.disabled = state !== 'online' || !elements.input.value.trim() || !username;
    };

    const showToast = (message) => {
        clearTimeout(toastTimer);
        elements.toast.textContent = message;
        elements.toast.classList.add('visible');
        toastTimer = setTimeout(() => elements.toast.classList.remove('visible'), 3000);
    };

    const stompFrame = (command, headers = {}, body = '') => {
        const headerLines = Object.entries(headers).map(([key, value]) => `${key}:${value}`);
        return `${command}\n${headerLines.join('\n')}\n\n${body}\0`;
    };

    const parseFrames = (payload) => payload
        .split('\0')
        .map(frame => frame.replace(/^\n+/, ''))
        .filter(Boolean)
        .map(frame => {
            const divider = frame.indexOf('\n\n');
            const head = divider >= 0 ? frame.slice(0, divider) : frame;
            const body = divider >= 0 ? frame.slice(divider + 2) : '';
            const lines = head.split('\n');
            const command = lines.shift();
            const headers = Object.fromEntries(lines.filter(Boolean).map(line => {
                const index = line.indexOf(':');
                return [line.slice(0, index), line.slice(index + 1)];
            }));
            return { command, headers, body };
        });

    const connect = () => {
        clearTimeout(reconnectTimer);
        setStatus('connecting', 'Conectando...');
        const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
        socket = new WebSocket(`${protocol}//${location.host}/llmcd-darkchat-websocket`);

        socket.addEventListener('open', () => {
            socket.send(stompFrame('CONNECT', {
                'accept-version': '1.2',
                'heart-beat': '0,0',
                host: location.host
            }));
        });

        socket.addEventListener('message', event => {
            if (event.data === '\n') return;
            for (const frame of parseFrames(event.data)) {
                if (frame.command === 'CONNECTED') {
                    connected = true;
                    socket.send(stompFrame('SUBSCRIBE', { id: 'darkchat-main', destination: '/topics/darkchat', ack: 'auto' }));
                    setStatus('online', 'Online');
                } else if (frame.command === 'MESSAGE') {
                    try {
                        const output = JSON.parse(frame.body);
                        renderMessage(output.message);
                    } catch {
                        showToast('Não foi possível ler uma mensagem recebida.');
                    }
                } else if (frame.command === 'ERROR') {
                    showToast(frame.headers.message || 'Erro na conexão com o chat.');
                }
            }
        });

        socket.addEventListener('close', () => {
            connected = false;
            setStatus('offline', 'Reconectando...');
            reconnectTimer = setTimeout(connect, 2500);
        });

        socket.addEventListener('error', () => socket.close());
    };

    const splitMessage = (raw) => {
        const separator = raw.indexOf(': ');
        return separator < 0
            ? { author: 'Anônimo', content: raw }
            : { author: raw.slice(0, separator), content: raw.slice(separator + 2) };
    };

    const renderMessage = (raw) => {
        const { author, content } = splitMessage(raw);
        const own = author === username;
        elements.emptyState?.remove();

        const article = document.createElement('article');
        article.className = `message${own ? ' own' : ''}`;

        const avatar = document.createElement('div');
        avatar.className = 'avatar';
        avatar.textContent = author.trim().charAt(0).toUpperCase() || '?';

        const wrapper = document.createElement('div');
        const meta = document.createElement('div');
        meta.className = 'message-meta';
        const authorElement = document.createElement('span');
        authorElement.className = 'message-author';
        authorElement.textContent = own ? 'Você' : author;
        const time = document.createElement('time');
        time.className = 'message-time';
        time.textContent = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' }).format(new Date());
        const bubble = document.createElement('div');
        bubble.className = 'message-bubble';
        bubble.textContent = content;

        meta.append(authorElement, time);
        wrapper.append(meta, bubble);
        article.append(avatar, wrapper);
        elements.messages.append(article);
        elements.messages.scrollTo({ top: elements.messages.scrollHeight, behavior: 'smooth' });
    };

    const saveName = () => {
        const value = elements.nameInput.value.trim();
        if (!value) return false;
        username = value;
        localStorage.setItem('darkchat.username', username);
        elements.currentUser.textContent = username;
        elements.send.disabled = !connected || !elements.input.value.trim();
        return true;
    };

    elements.form.addEventListener('submit', event => {
        event.preventDefault();
        const message = elements.input.value.trim();
        if (!connected || !username || !message) return;

        const body = JSON.stringify({ user: username, message });
        socket.send(stompFrame('SEND', {
            destination: '/app/new-message',
            'content-type': 'application/json',
            'content-length': new TextEncoder().encode(body).length
        }, body));
        elements.input.value = '';
        elements.input.style.height = 'auto';
        elements.send.disabled = true;
        elements.input.focus();
    });

    elements.input.addEventListener('input', () => {
        elements.input.style.height = 'auto';
        elements.input.style.height = `${Math.min(elements.input.scrollHeight, 120)}px`;
        elements.send.disabled = !connected || !username || !elements.input.value.trim();
    });

    elements.input.addEventListener('keydown', event => {
        if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault();
            elements.form.requestSubmit();
        }
    });

    elements.changeName.addEventListener('click', () => {
        elements.nameInput.value = username;
        elements.nameDialog.showModal();
        elements.nameInput.select();
    });

    elements.nameForm.addEventListener('submit', event => {
        if (event.submitter?.value === 'cancel') return;
        if (!saveName()) event.preventDefault();
    });

    if (username) {
        elements.currentUser.textContent = username;
    } else {
        elements.nameDialog.showModal();
    }

    connect();
})();
