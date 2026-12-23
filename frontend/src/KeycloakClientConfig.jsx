const getKeycloakConfig = () => {
    const config = {};
  
    // Dynamically load tenants from environment variables
    Object.keys(import.meta.env).forEach((key) => {
      if (key.startsWith("VITE_TENANT_")) {
        const [domain, clientId] = import.meta.env[key].split(":");
        config[domain] = clientId;
      }
    });
  
    return config;
  };
  
  export default getKeycloakConfig;
  