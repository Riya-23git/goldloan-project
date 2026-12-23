const swaggerAutogen = require("swagger-autogen")();

const doc = {
  info: {
    title: "GoldLoan API",
    description: "GoldLoan Backend API Documentation",
  },

  host: "localhost:8002",

  schemes: ["http"],

  securityDefinitions: {
    BearerAuth: {
      type: "apiKey",
      in: "header",
      name: "Authorization",
      description: "Enter JWT token",
    },
  },
};

const outputFile = "./swagger-output.json";

const routes = ["./index.js"];

swaggerAutogen(outputFile, routes, doc);