const { getUserId } = require("./User");

//branch = clientId
async function createClient(access_token, tenantname, clientId) {
  // const kcAdminClient = await getAdminClient(username,password,tenantName);
  const token = access_token;
  if (!token) return;

  const keycloakBaseUrl = `http://localhost:8080/admin/realms/${tenantname}/clients`;

  try {
    const response = await axios.post(
      keycloakBaseUrl,
      {
        clientId: clientId,
        enabled: true,
        publicClient: false, // Set to true for public clients
        directAccessGrantsEnabled: true,
      },
      {
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
      }
    );

    //console.log("Client created successfully:", response.status);
  } catch (error) {
    console.error(
      "Error creating client:",
      error.response?.data || error.message
    );
  }
}

async function getClientId(access_token, realmName, clientName) {
  try {
    const response = await axios.get(
      `http://localhost:8080/admin/realms/${realmName}/clients`,
      {
        headers: { Authorization: `Bearer ${access_token}` },
      }
    );

    const client = response.data.find((c) => c.clientId === clientName);
    if (!client) throw new Error(`Client "${clientName}" not found.`);

    return client.id;
  } catch (error) {
    console.error(
      "Error fetching client ID:",
      error.response?.data || error.message
    );
    throw error;
  }
}

async function createClientRole(access_token, realmName, clientName, roleName) {
  const clientId = await getClientId(realmName, clientName);

  try {
    const response = await axios.post(
      `http://localhost:8080/admin/realms/${realmName}/clients/${clientId}/roles`,
      {
        name: roleName,
        description: `Role for ${clientName}`,
        composite: false,
        clientRole: true,
        containerId: clientId,
      },
      {
        headers: {
          Authorization: `Bearer ${access_token}`,
          "Content-Type": "application/json",
        },
      }
    );

    //console.log(
    //   `Client role "${roleName}" created successfully in client "${clientName}".`
    // );
  } catch (error) {
    console.error(
      "Error creating client role:",
      error.response?.data || error.message
    );
  }
}

async function getClientRole(access_token, realmName, clientId, roleName) {
  const token = access_token;

  try {
    const response = await axios.get(
      `http://localhost:8080/admin/realms/${realmName}/clients/${clientId}/roles`,
      {
        headers: { Authorization: `Bearer ${token}` },
      }
    );

    const role = response.data.find((r) => r.name === roleName);
    if (!role) throw new Error(`Role "${roleName}" not found.`);

    return role;
  } catch (error) {
    console.error(
      "Error fetching client role:",
      error.response?.data || error.message
    );
    throw error;
  }
}

async function assignClientRoleToUser(
  token,
  realmName,
  username,
  clientName,
  roleName
) {
  const userId = await getUserId(token, realmName, username);
  const clientId = await getClientId(token, realmName, clientName);
  const role = await getClientRole(token, realmName, clientId, roleName);

  try {
    await axios.post(
      `http://localhost:8080/admin/realms/${realmName}/users/${userId}/role-mappings/clients/${clientId}`,
      [role],
      {
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
      }
    );

    //console.log(
    //   `Role "${roleName}" assigned to user "${username}" for client "${clientName}".`
    // );
  } catch (error) {
    console.error(
      "Error assigning client role:",
      error.response?.data || error.message
    );
  }
}

module.exports = {
  createClient,
  getClientId,
  createClientRole,
  getClientRole,
  assignClientRoleToUser,
};

// // Example Usage: Assign "manager-role" in "my-client" to user "john"
// assignClientRoleToUser("my-realm", "john", "my-client", "manager-role");

// // Example: Create a "user-manager" role for the "my-client" client in "my-realm"
// createClientRole("my-realm", "my-client", "user-manager");

// createClient('my-new-client'); // Change 'my-new-client' to your desired clientId
