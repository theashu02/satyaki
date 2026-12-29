import { closeMongo, initMongo } from "./mongo";
import { closeValkey, initValkey } from "./valkey";
import { withLogging } from "../logger";

export { closeMongo, getMemory, getMongoStore, initMongo } from "./mongo";
export { closeValkey, getValkey, initValkey } from "./valkey";

export const initConnections = withLogging("db.initConnections", async () => {
  await Promise.all([initMongo(), initValkey()]);
});

export const closeConnections = withLogging("db.closeConnections", async () => {
  closeValkey();
  await closeMongo();
});
