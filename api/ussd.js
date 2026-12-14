const querystring = require('querystring');
const { processUssdCallback } = require('../ussd/server');

function parseBody(req) {
  const { body } = req;
  if (body && typeof body === 'object' && !Buffer.isBuffer(body)) {
    return Promise.resolve(body);
  }

  if (typeof body === 'string' || Buffer.isBuffer(body)) {
    return Promise.resolve(parseRawBody(body.toString(), req.headers['content-type']));
  }

  if (req.readableEnded) {
    return Promise.resolve({});
  }

  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', chunk => raw += chunk);
    req.on('end', () => {
      try {
        resolve(parseRawBody(raw, req.headers['content-type']));
      } catch (error) {
        reject(error);
      }
    });
    req.on('error', reject);
  });
}

function parseRawBody(raw, contentType = '') {
  if (contentType.includes('application/json')) {
    return JSON.parse(raw);
  }

  return querystring.parse(raw);
}

module.exports = async function ussdHandler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (req.method === 'GET') {
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ status: 'online', service: 'USSD callback' }));
    return;
  }

  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.setHeader('Allow', 'GET, POST, OPTIONS');
    res.end('Method Not Allowed');
    return;
  }

  try {
    const response = await processUssdCallback(await parseBody(req));
    res.statusCode = 200;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Length', Buffer.byteLength(response));
    res.end(response);
  } catch (error) {
    console.error('USSD Processing Exception:', error);
    const response = 'END System temporarily unavailable. Please try dialing *384*20# later.';
    res.statusCode = 200;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Length', Buffer.byteLength(response));
    res.end(response);
  }
};
