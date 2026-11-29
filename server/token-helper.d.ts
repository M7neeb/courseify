declare const helper: {
  fetch(request: Request, env: { GOOGLE_CLIENT_ID?: string; GOOGLE_CLIENT_SECRET?: string }): Promise<Response>;
};
export default helper;
