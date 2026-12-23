import Keycloak from "keycloak-js";

let keycloak = null;

export const initKeycloak = (clientId,realm=null) => {
  realm=import.meta.env.VITE_KEYCLOAK_REALM
  keycloak = new Keycloak({
    url: import.meta.env.VITE_KEYCLOAK_URL,
    realm: realm,
    clientId: clientId,
  });

  return keycloak.init({
    onLoad: "login-required",
    pkceMethod: "S256",
    checkLoginIframe: false,
  });
};

export const getKeycloak = () => keycloak;
