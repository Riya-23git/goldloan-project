const { default: axios } = require("axios");
const {AppError} = require("../Logics/AppError");

async function createRealm(access_token,realmName) {
    //console.log(access_token,realmName)

    try {
        const response = await axios.post("http://localhost:8080/admin/realms", {
            id: realmName,
            realm: realmName,
            enabled: true,
        }, {
            headers: {
                "Authorization": `Bearer ${access_token}`,
                "Content-Type": "application/json"
            }
        });

        //console.log(`Realm "${realmName}" created successfully.`);
    } catch (error) {
        throw new AppError(error.response.data.errorMessage, error.response.status);
    }
}

module.exports={createRealm}

// // Call function with your realm name
// createRealm("my-new-realm");
