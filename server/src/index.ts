import {
  createEndpoint,
  createRouter,
  defineRoom,
  defineServer,
} from "@colyseus/core";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { AnimalBattleRoom } from "./rooms/AnimalBattleRoom.js";

const port = Number(process.env.PORT ?? 2567);

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error(`Invalid PORT value: ${process.env.PORT}`);
}

const server = defineServer({
  transport: new WebSocketTransport(),
  rooms: {
    animal_battle: defineRoom(AnimalBattleRoom),
  },
  routes: createRouter({
    health: createEndpoint("/health", { method: "GET" }, async () => ({
      status: "ok",
    })),
  }),
});

await server.listen(port, "0.0.0.0");
console.info(`[Animal Ball Battle] Server listening on 0.0.0.0:${port}`);
