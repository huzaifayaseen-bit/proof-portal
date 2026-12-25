import { roomRoute } from "@/adapters/realtime/room";
export const GET = roomRoute(false);
export const POST = roomRoute(false, true);
