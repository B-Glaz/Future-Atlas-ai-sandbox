/** Header the frontend proxy uses to prove a request came through it. */
export const INTERNAL_SECRET_HEADER = "x-fa-internal";
/** Real browser IP, forwarded by the frontend proxy. Trusted only alongside a valid internal secret. */
export const CLIENT_IP_HEADER = "x-fa-client-ip";
/** Anonymous visitor id assigned by the frontend proxy. */
export const VISITOR_HEADER = "x-fa-visitor";
export const VISITOR_COOKIE = "fa_visitor";
