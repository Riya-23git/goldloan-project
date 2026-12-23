const Keycloak = require("keycloak-connect");

async function keycloakConnect(username, password, realm, clientId) {
    // Configure Keycloak based on provided parameters
    const config = {
        "realm": realm,  // Dynamic realm
        "auth-server-url": `${process.env.KEYCLOAK_URL}`,  // Keycloak server URL
        "ssl-required": "none",
        "resource": clientId,  // Dynamic client ID
        "bearer-only": true  // Ensures that the server is only acting as a bearer token validator
    };

    // Initialize and return a new Keycloak instance
    const keycloak = new Keycloak({}, config);

    // Authenticate with the provided username and password using the Keycloak instance
    // Note: This would require using the Keycloak token endpoint or introspection
    // to fetch a token (since keycloak-connect is more for middleware).
    // `keycloak-connect` itself doesn't manage authentication through username and password
    // directly but validates tokens passed in HTTP headers.

    // For username/password authentication, use Keycloak's token endpoint or admin API
    // (with axios or keycloak-admin package).

    return keycloak;
}

module.exports = { keycloakConnect };
