To run the Indian Railways Controller Master Chart application from scratch, follow these instructions for the backend, frontend, and GitHub commits.

1. Run the Backend (Server & Database)
The backend is built with Express and MongoDB. You need to have MongoDB installed on your system.

Start MongoDB Database Service In a terminal (PowerShell or Command Prompt):

powershell
mongod
(You can keep this terminal running in the background).

Start the Backend Server Open a new terminal in the project root and run:

powershell
npm run server:dev
This will watch for changes in 

server.ts
 and restart automatically.
The server usually runs on http://localhost:5000 (check your 

.env
 for PORT).
2. Run the Frontend (React App)
The frontend is built with React and Vite.

Start the Development Server Open a third terminal in the project root and run:
powershell
npm run dev
Once started, you can access the app at http://localhost:5173.
The browser will update automatically whenever you save code changes.