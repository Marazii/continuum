import express from 'express';
import profilesRouter from './lmef/profiles/router';
import publicProfilesRouter from './public-api/routes/profiles';
import apiKeysRouter from './public-api/routes/apiKeys';

const app = express();

app.use(express.json());

// Internal LMEF profiles API
app.use('/api/lmef/profiles', profilesRouter);

// Public third-party API v1
app.use('/api/public/v1/profiles', publicProfilesRouter);

// Developer API key management
app.use('/api/v1/developer/api-keys', apiKeysRouter);

export default app;