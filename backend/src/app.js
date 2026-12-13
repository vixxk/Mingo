const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const path = require('path');
const routes = require('./routes');
const BRAND = require('./config/brand');
console.log('DEBUG: Routes mounted: ', routes.stack.map(r => r.route ? r.route.path : r.name));
const { errorHandler, notFoundHandler } = require('./middlewares/errorHandler');

const app = express();
app.get('/ping', (req, res) => res.json({ status: 'ok' }));


app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({
  origin: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: '*',
  credentials: true
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));


if (process.env.NODE_ENV !== 'test') {
  app.use(morgan('dev'));
}


app.use((req, res, next) => {
  res.setHeader('X-Powered-By', BRAND.apiName);
  // TukTuk: res.setHeader('X-Powered-By', 'TukTuk API');
  next();
});

// Account Deletion & Legal Web Pages (Served directly via backend URL)
app.get('/delete-account', (req, res) => {
  res.sendFile(path.join(__dirname, 'views', 'delete-account.html'));
});

app.get(['/privacy-policy', '/api/privacy-policy'], (req, res) => {
  res.sendFile(path.join(__dirname, 'views', 'privacy-policy.html'));
});

app.get(['/terms', '/api/terms'], (req, res) => {
  res.sendFile(path.join(__dirname, 'views', 'terms.html'));
});

app.use('/api', routes);


app.get('/', (req, res) => {
  res.json({
    name: BRAND.apiName,
    // TukTuk: name: 'TukTuk API',
    version: '1.0.0',
    description: 'Connect with listeners via audio/video calls',
    docs: '/api/health',
  });
});


app.use(notFoundHandler);


app.use(errorHandler);

//Trial
module.exports = app;
