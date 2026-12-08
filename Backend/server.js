import "dotenv/config";
import http from "node:http";
import app from "./src/app.js";
import connectDB from "./src/db/db.js";
import { initSocket } from "./src/socket/index.js";

const port = process.env.PORT || 3000;

await connectDB();

const server = http.createServer(app);
initSocket(server);

server.listen(port, () => {
    console.log(`Example app listening on port ${port}`);
});