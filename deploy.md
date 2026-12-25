# Build each service independently from the repository root
docker build -f apps/api/Dockerfile -t satyaki-api .
docker build -f apps/worker/Dockerfile -t satyaki-worker .
docker build -f apps/web/Dockerfile --build-arg NEXT_PUBLIC_API_URL=https://api.yourdomain.com -t satyaki-web .