import { roomRoute } from "@/adapters/realtime/room";
export const GET = roomRoute(true);
export const POST = roomRoute(true, true);
