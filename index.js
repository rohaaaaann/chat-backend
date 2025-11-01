const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const cors = require('cors');

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

app.use(cors());
app.use(express.json());

// Store connected users
const users = new Map();
const chatRooms = new Map();

// Initialize default chat room
chatRooms.set('general', {
  id: 'general',
  name: 'General',
  messages: []
});

// Basic health check endpoint
app.get('/', (req, res) => {
  res.send('Chat Server is Running! 🚀');
});

app.get('/health', (req, res) => {
  res.json({ 
    status: 'ok', 
    users: users.size,
    timestamp: new Date().toISOString()
  });
});

io.on('connection', (socket) => {
  console.log('New client connected:', socket.id);

  // User joins
  socket.on('user:join', (userData) => {
    const user = {
      id: socket.id,
      username: userData.username,
      avatar: userData.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${userData.username}`,
      status: 'online'
    };
    
    users.set(socket.id, user);
    
    // Join default room
    socket.join('general');
    
    // Broadcast updated user list to all clients
    io.emit('users:update', Array.from(users.values()));
    
    // Send existing messages to the new user
    const generalRoom = chatRooms.get('general');
    socket.emit('messages:history', generalRoom.messages);
    
    console.log(`User ${user.username} joined`);
  });

  // Send message
  socket.on('message:send', (messageData) => {
    const user = users.get(socket.id);
    if (!user) return;

    const message = {
      id: Date.now().toString(),
      text: messageData.text,
      userId: user.id,
      username: user.username,
      avatar: user.avatar,
      timestamp: new Date(),
      roomId: messageData.roomId || 'general'
    };

    // Store message in room
    const room = chatRooms.get(message.roomId);
    if (room) {
      room.messages.push(message);
      
      // Keep only last 100 messages
      if (room.messages.length > 100) {
        room.messages.shift();
      }
    }

    // Broadcast message to all users in the room
    io.to(message.roomId).emit('message:new', message);
  });

  // User typing indicator
  socket.on('user:typing', (data) => {
    const user = users.get(socket.id);
    if (user) {
      socket.broadcast.to(data.roomId || 'general').emit('user:typing', {
        userId: user.id,
        username: user.username,
        isTyping: data.isTyping
      });
    }
  });

  // User disconnect
  socket.on('disconnect', () => {
    const user = users.get(socket.id);
    if (user) {
      console.log(`User ${user.username} disconnected`);
      users.delete(socket.id);
      io.emit('users:update', Array.from(users.values()));
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running on port ${PORT}`);
});
