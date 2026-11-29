import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { TicketDomainService } from "./domain.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataFile = path.join(__dirname, "..", "data", "store.json");
const domain = new TicketDomainService({ dataFile });

function extractToken(req) {
  const header = req.headers.authorization || "";
  if (header.startsWith("Bearer ")) {
    return header.slice(7).trim();
  }
  return null;
}

function sendJson(res, status, payload) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, PATCH, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
  });
  res.end(JSON.stringify(payload));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf-8")));
      } catch {
        const err = new Error("JSON inválido no corpo da requisição.");
        err.status = 400;
        reject(err);
      }
    });
    req.on("error", reject);
  });
}

async function routeRequest(req, res) {
  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, PATCH, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
    });
    res.end();
    return;
  }

  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  const pathname = url.pathname;
  const token = extractToken(req);

  try {
    if (req.method === "GET" && pathname === "/api/health") {
      return sendJson(res, 200, { status: "ok", service: "nassauTickets" });
    }
    if (req.method === "GET" && pathname === "/api/snapshot") {
      return sendJson(res, 200, domain.getSnapshot(token));
    }
    if (req.method === "POST" && pathname === "/api/auth/login") {
      const body = await readBody(req);
      return sendJson(res, 200, await domain.login(body.username, body.password));
    }
    if (req.method === "POST" && pathname === "/api/auth/logout") {
      await domain.logout(token);
      return sendJson(res, 200, { ok: true });
    }
    if (req.method === "POST" && pathname === "/api/tickets") {
      const body = await readBody(req);
      return sendJson(res, 201, await domain.issue(body.type));
    }
    if (req.method === "POST" && pathname === "/api/tickets/call-next") {
      const body = await readBody(req);
      return sendJson(res, 200, await domain.callNext(body.counter, token));
    }

    const ticketActionMatch = pathname.match(
      /^\/api\/tickets\/([^/]+)\/actions$/,
    );
    if (req.method === "POST" && ticketActionMatch) {
      const body = await readBody(req);
      return sendJson(
        res,
        200,
        await domain.act(decodeURIComponent(ticketActionMatch[1]), body.action, token),
      );
    }

    if (req.method === "POST" && pathname === "/api/attendants") {
      const body = await readBody(req);
      return sendJson(res, 201, await domain.createAttendant(body, token));
    }

    const attendantToggleMatch = pathname.match(
      /^\/api\/attendants\/([^/]+)\/toggle$/,
    );
    if (req.method === "PATCH" && attendantToggleMatch) {
      return sendJson(
        res,
        200,
        await domain.toggleAttendant(
          decodeURIComponent(attendantToggleMatch[1]),
          token,
        ),
      );
    }

    if (req.method === "POST" && pathname === "/api/counters") {
      const body = await readBody(req);
      return sendJson(res, 201, await domain.createCounter(body.label, token));
    }

    const counterToggleMatch = pathname.match(
      /^\/api\/counters\/([^/]+)\/toggle$/,
    );
    if (req.method === "PATCH" && counterToggleMatch) {
      return sendJson(
        res,
        200,
        await domain.toggleCounter(counterToggleMatch[1], token),
      );
    }

    if (req.method === "PATCH" && pathname === "/api/schedule/open") {
      const body = await readBody(req);
      domain.setOpen(body.open);
      return sendJson(res, 200, { open: domain.state.open });
    }

    if (req.method === "PATCH" && pathname === "/api/schedule/mode") {
      const body = await readBody(req);
      domain.setScheduleMode(body.scheduleMode);
      return sendJson(res, 200, { scheduleMode: domain.state.scheduleMode });
    }

    if (req.method === "POST" && pathname === "/api/demo/reset") {
      domain.resetState();
      domain.saveToDisk();
      return sendJson(res, 200, { ok: true });
    }

    return sendJson(res, 404, { error: "Rota não encontrada." });
  } catch (error) {
    const status = error.status || 500;
    return sendJson(res, status, {
      error: error.message || "Erro interno do servidor.",
    });
  }
}

const port = Number(process.env.PORT || 3001);
const server = http.createServer((req, res) => {
  void routeRequest(req, res);
});

server.listen(port, () => {
  console.log(`nassauTickets API em execução na porta ${port}`);
});
