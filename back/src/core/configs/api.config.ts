import 'dotenv/config';
import { get } from 'env-var';

export const apiConfig = {
  port: get('PORT').default('3001').asPortNumber(),
  apiKey: get('API_KEY').required().asString(),
};
