import { ErrorRequestHandler, RequestHandler } from "express";

export const authNotFound: RequestHandler = (_req, res) => {
  res.status(404).json({ message: "La ruta de autenticación solicitada no existe." });
};

export const authErrorHandler: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }
  const status = error?.type === "entity.parse.failed" ? 400
    : error?.type === "entity.too.large" ? 413 : 500;
  res.status(status).json({
    message: status === 400 ? "El cuerpo de la solicitud debe ser JSON válido."
      : status === 413 ? "La solicitud supera el tamaño permitido."
      : "No fue posible procesar la solicitud de autenticación.",
  });
};
