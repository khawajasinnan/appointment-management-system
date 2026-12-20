'use strict';

const logger = require('../logger');
const HttpError = require('../utils/httpError');

function notFound(req, res) {
  res.status(404).json({ error: 'Resource not found' });
}

 
function errorHandler(err, req, res, next) {
  if (err instanceof HttpError) {
    const body = { error: err.message };
    if (err.details) body.details = err.details;
    return res.status(err.status).json(body);
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Request body is not valid JSON' });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request body is too large' });
  }
  // Unexpected error: log it with details but never leak internals to clients (NFR-12).
  logger.error('Unhandled request error', { method: req.method, path: req.originalUrl, error: err });
  return res.status(500).json({ error: 'Something went wrong, please try again later' });
}

module.exports = { notFound, errorHandler };
