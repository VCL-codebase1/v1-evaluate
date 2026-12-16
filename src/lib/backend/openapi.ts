export const openApiDocument = {
  openapi: "3.0.3",
  info: {
    title: "V11 Estimate API",
    version: "1.2.1",
    description:
      "Bearer-token API for estimate workflows, version 1.2.1. Authenticate with POST /api/v1/auth/login using provisioned user credentials and send the access token as Authorization: Bearer <token>. This API is separate from the web workspace.\n\n"
      + "Workflow hierarchy: Representative → Line Manager → Sales Director (and reverse on return). "
      + "Line Manager `approved` advances to Sales Director. Sales Director `approved` finally approves. "
      + "`returned` sends the estimate one step back (SD→LM, LM→Representative) and requires a clarification `comment`. "
      + "`rejected` permanently locks the sheet for total rework and also requires `comment`.\n\n"
      + "Sheet lines include brand/model (`manufacturer`, `model`), per-row `source` (Local, Air, or Sea/Freight), optional `requestedQty`, and optional client `preferredCurrency`. "
      + "Absolute amount fields: bank1Amount, freight, delivery, soncapAmount, sea customsAmount, warehouse, and sea installation. "
      + "Percentage fields (editable on sheet): markup, surchargeRate, insuranceRate, bank2Rate, vatRate, withholdingRate, air customsRate, agencyRate, shippingRate. "
      + "When preferredCurrency is a non-NGN value (for example USD), displayed totals are shown in that currency.",
  },
  servers: [{ url: "/" }],
  tags: [
    { name: "Auth" },
    { name: "Estimates" },
    { name: "Approvals" },
    { name: "Audit" },
    { name: "Reference" },
  ],
  components: {
    securitySchemes: {
      bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" },
    },
    schemas: {
      Error: {
        type: "object",
        properties: { error: { type: "string" } },
      },
      User: {
        type: "object",
        properties: {
          id: { type: "string" },
          email: { type: "string" },
          name: { type: "string" },
          role: {
            type: "string",
            enum: ["Representative", "Line Manager", "Sales Director", "Admin", "Super Admin"],
          },
        },
      },
      ReviewStage: {
        type: "string",
        enum: ["draft", "in_review", "approved", "returned", "rejected"],
        description:
          "draft = editable draft; in_review = awaiting LM or SD; approved = finally approved; returned = sent back for correction; rejected = total rework, permanently locked",
      },
      WorkflowStep: {
        type: "string",
        enum: ["created", "line_manager", "sales_director", "final"],
      },
      PreferredCurrency: {
        type: "string",
        enum: ["", "NGN", "USD", "EUR", "GBP", "JPY", "OTHER"],
        description:
          "Client preferred currency for sheet display. Empty or NGN keeps NGN totals. Other values display sheet totals in that currency.",
      },
      Decision: {
        type: "string",
        enum: ["approved", "returned", "rejected"],
        description:
          "approved = advance or finally approve; returned = return for correction (requires comment); rejected = total rework and lock sheet (requires comment)",
      },
      Line: {
        type: "object",
        required: ["item", "source", "currency", "qty", "base", "freight", "msc"],
        properties: {
          id: { type: "string" },
          item: { type: "string" },
          source: {
            type: "string",
            enum: ["Local", "Air", "Sea"],
            description: "Per-row sourcing mode. Sea is shown as Freight in the UI.",
          },
          currency: { type: "string", enum: ["NGN", "USD", "EUR", "GBP", "JPY", "OTHER"] },
          qty: { type: "string", description: "Pack / evaluation quantity. Required on named lines. Drives the line total." },
          requestedQty: {
            type: "string",
            description: "Optional client inquiry quantity. Editable. Empty is allowed. Does not change the line total.",
          },
          base: { type: "string" },
          freight: { type: "string" },
          msc: { type: "string", description: "Other charges" },
          itemNumber: { type: "string" },
          manufacturer: { type: "string", description: "Brand" },
          model: { type: "string", description: "Model" },
          partNumber: { type: "string" },
          specification: { type: "string" },
          unit: { type: "string" },
          supplier: { type: "string" },
          sourcing: { type: "string", enum: ["Local", "Foreign"] },
          delivery: { type: "string", description: "Delivery amount (not a percentage)." },
          deliveryZone: {
            type: "string",
            enum: ["within_city", "outside_lagos", "outside_state", "none"],
          },
          warehouse: { type: "string", description: "Sea terminal + warehousing amount." },
          markup: {
            type: "string",
            description: "Markup percentage (for example \"10\" for 10%).",
          },
          installation: {
            type: "string",
            description: "Sea: absolute amount. Local/Air: percentage of line total.",
          },
          bank1Amount: { type: "string", description: "Bank 1 absolute amount." },
          bank2Rate: { type: "string", description: "Bank 2 percentage override." },
          surchargeRate: { type: "string", description: "Energy surcharge percentage override." },
          insuranceRate: { type: "string", description: "Insurance percentage override." },
          vatRate: { type: "string", description: "VAT percentage (editable on sheet)." },
          withholdingRate: { type: "string", description: "Withholding tax percentage (editable on sheet)." },
          customsRate: { type: "string", description: "Air customs percentage override." },
          customsAmount: { type: "string", description: "Sea duty absolute amount." },
          agencyRate: { type: "string" },
          shippingRate: { type: "string" },
          soncapAmount: { type: "string", description: "SONCAP absolute amount per shipment." },
          applySoncap: { type: "boolean" },
          exchangeRateOverride: { type: "string" },
          freightType: { type: "string", enum: ["Courier", "Airport"] },
          localType: { type: "string", enum: ["Standard", "Purchase"] },
        },
      },
      Sheet: {
        type: "object",
        properties: {
          estimateId: { type: "string" },
          version: { type: "string" },
          reviewStage: { $ref: "#/components/schemas/ReviewStage" },
          preferredCurrency: { $ref: "#/components/schemas/PreferredCurrency" },
          lines: { type: "array", items: { $ref: "#/components/schemas/Line" } },
          submittedAt: { type: "string", nullable: true },
          submittedBy: { type: "string", nullable: true },
          rates: { type: "object", additionalProperties: { type: "number" } },
          summary: {
            type: "object",
            properties: {
              grandTotalNgn: { type: "number" },
              itemCount: { type: "number" },
            },
          },
        },
      },
    },
  },
  security: [{ bearerAuth: [] }],
  paths: {
    "/api/v1/auth/login": {
      post: {
        tags: ["Auth"],
        security: [],
        summary: "Issue an access token and a refresh token",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["email", "password"],
                properties: { email: { type: "string" }, password: { type: "string" } },
              },
            },
          },
        },
        responses: {
          "200": { description: "Tokens and the signed-in user" },
          "401": { description: "Unknown email or password", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
        },
      },
    },
    "/api/v1/auth/refresh": {
      post: {
        tags: ["Auth"],
        security: [],
        summary: "Rotate a refresh token",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { type: "object", required: ["refreshToken"], properties: { refreshToken: { type: "string" } } },
            },
          },
        },
        responses: { "200": { description: "New token pair" }, "401": { description: "Refresh token rejected" } },
      },
    },
    "/api/v1/auth/logout": {
      post: {
        tags: ["Auth"],
        summary: "Revoke the current refresh token",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { type: "object", required: ["refreshToken"], properties: { refreshToken: { type: "string" } } },
            },
          },
        },
        responses: { "204": { description: "Revoked" } },
      },
    },
    "/api/v1/auth/me": {
      get: {
        tags: ["Auth"],
        summary: "Current user from the access token",
        responses: { "200": { description: "User" }, "401": { description: "Missing or expired token" } },
      },
    },
    "/api/v1/estimates": {
      get: { tags: ["Estimates"], summary: "Quotation queue", responses: { "200": { description: "Estimates" } } },
      post: {
        tags: ["Estimates"],
        summary: "Create an RFQ estimate",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["title", "clientName"],
                properties: {
                  title: { type: "string" },
                  clientName: { type: "string" },
                  description: { type: "string" },
                },
              },
            },
          },
        },
        responses: { "201": { description: "Created" }, "400": { description: "Missing title or client" } },
      },
    },
    "/api/v1/estimates/{id}": {
      get: {
        tags: ["Estimates"],
        summary: "Estimate header",
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: { "200": { description: "Estimate" }, "404": { description: "Not found" } },
      },
    },
    "/api/v1/estimates/{id}/sheet": {
      get: {
        tags: ["Estimates"],
        summary: "Cost breakdown, preferred currency, and workflow position",
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: {
          "200": {
            description: "Sheet, totals, preferredCurrency, and workflow",
            content: { "application/json": { schema: { $ref: "#/components/schemas/Sheet" } } },
          },
          "404": { description: "Not found" },
        },
      },
      put: {
        tags: ["Estimates"],
        summary: "Replace sheet lines (and optional preferredCurrency) while the estimate is still editable",
        description:
          "Locked when reviewStage is approved or rejected. Line Manager and Sales Director may edit during in_review. "
          + "preferredCurrency controls client-facing total display (non-NGN hides NGN totals in the UI).",
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["lines"],
                properties: {
                  lines: { type: "array", items: { $ref: "#/components/schemas/Line" } },
                  preferredCurrency: { $ref: "#/components/schemas/PreferredCurrency" },
                },
              },
            },
          },
        },
        responses: {
          "200": { description: "Saved sheet" },
          "403": { description: "Not allowed to edit" },
          "409": { description: "Locked (approved, rejected, or in review for non-reviewers)" },
        },
      },
    },
    "/api/v1/estimates/{id}/submit": {
      post: {
        tags: ["Approvals"],
        summary: "Submit the estimate for review",
        description:
          "Representative submissions go to Line Manager. Line Manager submissions skip to Sales Director. "
          + "Sales Director submissions finalize as approved. Rejected estimates cannot be resubmitted.",
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: {
          "200": { description: "Submitted" },
          "400": { description: "No items, rejected, or already submitted" },
          "409": { description: "Already submitted" },
        },
      },
    },
    "/api/v1/estimates/{id}/decision": {
      post: {
        tags: ["Approvals"],
        summary: "Approve, return for correction, or reject (total rework)",
        description:
          "Line Manager acts while workflowStep is line_manager (or created). "
          + "Sales Director acts while workflowStep is sales_director.\n\n"
          + "- approved: LM advances to Sales Director; SD finally approves.\n"
          + "- returned: sends one step back (SD→LM, LM→Representative). Requires comment.\n"
          + "- rejected: total rework — permanently locks the sheet. Requires comment.",
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["decision"],
                properties: {
                  decision: { $ref: "#/components/schemas/Decision" },
                  comment: {
                    type: "string",
                    description: "Required clarification note when decision is returned or rejected.",
                  },
                },
              },
              examples: {
                approve: {
                  summary: "Line Manager approve / send to SD",
                  value: { decision: "approved" },
                },
                returnForCorrection: {
                  summary: "Return for correction",
                  value: { decision: "returned", comment: "Please revise freight on line 2." },
                },
                rejectTotalRework: {
                  summary: "Reject — total rework",
                  value: { decision: "rejected", comment: "Scope is wrong; start a new estimate." },
                },
              },
            },
          },
        },
        responses: {
          "200": { description: "Updated workflow / locked sheet" },
          "400": { description: "Missing clarification note for returned/rejected" },
          "403": { description: "Wrong role for this workflow step" },
          "409": { description: "Not in review" },
        },
      },
    },
    "/api/v1/approvals": {
      get: {
        tags: ["Approvals"],
        summary: "Estimates currently in the approval queue",
        responses: { "200": { description: "Queue" } },
      },
    },
    "/api/v1/audit": {
      get: {
        tags: ["Audit"],
        summary: "History rows (includes return/reject notes)",
        parameters: [{ name: "estimateId", in: "query", schema: { type: "string" } }],
        responses: { "200": { description: "Events" } },
      },
    },
    "/api/v1/exchange-rates": {
      get: { tags: ["Reference"], summary: "Rates applied to foreign totals", responses: { "200": { description: "Rates" } } },
      put: {
        tags: ["Reference"],
        summary: "Update USD, EUR, GBP, or JPY rates and floatation. Sales Director or an organization administrator.",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  USD: { type: "number" },
                  EUR: { type: "number" },
                  GBP: { type: "number" },
                  JPY: { type: "number" },
                },
              },
            },
          },
        },
        responses: { "200": { description: "Saved rates" } },
      },
    },
    "/api/v1/clients": {
      get: { tags: ["Reference"], summary: "Clients derived from estimates", responses: { "200": { description: "Clients" } } },
    },
    "/api/v1/directory": {
      get: {
        tags: ["Directory"],
        summary: "Saved clients or suppliers",
        parameters: [{ name: "kind", in: "query", required: true, schema: { type: "string", enum: ["client", "supplier"] } }],
        responses: { "200": { description: "Records" } },
      },
      post: {
        tags: ["Directory"],
        summary: "Add one record or import rows",
        requestBody: { required: true, content: { "application/json": { schema: { type: "object" } } } },
        responses: { "201": { description: "Saved" } },
      },
    },
    "/api/v1/pricing-rules": {
      get: { tags: ["Pricing"], summary: "Organization pricing percentages", responses: { "200": { description: "Rules" } } },
      put: {
        tags: ["Pricing"],
        summary: "Save pricing rules. Sales Director or an organization administrator.",
        responses: { "200": { description: "Saved rules" } },
      },
    },
    "/api/v1/quotations/{id}": {
      get: { tags: ["Quotations"], summary: "Quotation terms and issued copies", responses: { "200": { description: "Quotation" } } },
      put: { tags: ["Quotations"], summary: "Save terms or append an issued copy", responses: { "200": { description: "Saved quotation" } } },
    },
    "/api/v1/reports": {
      get: { tags: ["Reference"], summary: "Finally approved quotations", responses: { "200": { description: "Reports" } } },
    },
    "/api/v1/dashboard": {
      get: { tags: ["Reference"], summary: "Estimate counts", responses: { "200": { description: "Counts" } } },
    },
  },
} as const;
