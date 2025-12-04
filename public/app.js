// public/app.js
(() => {
  const socket = io();

  const usernameInput = document.getElementById('usernameInput');
  const partnerInput = document.getElementById('partnerInput');
  const roomInput = document.getElementById('roomInput');
  const joinBtn = document.getElementById('joinBtn');
  const sendBtn = document.getElementById('sendBtn');
  const messageInput = document.getElementById('messageInput');
  const messagesDiv = document.getElementById('messages');
  const disconnectBtn = document.getElementById('disconnectBtn');
  const endSessionBtn = document.getElementById('endSessionBtn');

  let currentRoom = null;
  let myName = null;

  function appendSystem(msg) {
    const d = document.createElement('div');
    d.className = 'sys';
    d.textContent = msg;
    messagesDiv.appendChild(d);
    messagesDiv.scrollTop = messagesDiv.scrollHeight;
  }
  function appendMessage({ username, text }) {
    const d = document.createElement('div');
    d.className = 'msg';
    const who = document.createElement('strong');
    who.textContent = username + ': ';
    d.appendChild(who);
    d.appendChild(document.createTextNode(text));
    messagesDiv.appendChild(d);
    messagesDiv.scrollTop = messagesDiv.scrollHeight;
  }

  joinBtn.addEventListener('click', () => {
    const username = (usernameInput.value || 'Anonymous').trim();
    const roomId = (roomInput.value || '').trim();
    myName = username;
    socket.emit('join-room', { roomId, username });
    appendSystem('Joining room...');
  });

  socket.on('joined', ({ roomId, participants }) => {
    currentRoom = roomId;
    appendSystem(`Joined ${roomId}. Participants: ${participants.join(', ')}`);
  });

  socket.on('user-joined', ({ username }) => {
    appendSystem(`${username} joined the room`);
  });

  socket.on('chat-message', (m) => {
    appendMessage(m);
  });

  socket.on('user-left', ({ username }) => {
    appendSystem(`${username} left the room`);
  });

  sendBtn.addEventListener('click', () => {
    const text = (messageInput.value || '').trim();
    if (!text) return;
    if (!currentRoom) { appendSystem('You must join a room first'); return; }
    socket.emit('chat-message', { roomId: currentRoom, text });
    appendMessage({ username: myName || 'Me', text });
    messageInput.value = '';
  });

  disconnectBtn.addEventListener('click', () => {
    socket.disconnect();
    appendSystem('Disconnected from server');
  });

  endSessionBtn.addEventListener('click', () => {
    // demo: just disconnect + reload page
    socket.disconnect();
    appendSystem('Session ended — reloading');
    setTimeout(() => location.reload(), 800);
  });

  // allow pressing Enter in message input
  messageInput.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') sendBtn.click();
  });

  // small connection indicator
  socket.on('connect', () => appendSystem('Connected to server'));
  socket.on('disconnect', () => appendSystem('Socket disconnected'));
})();