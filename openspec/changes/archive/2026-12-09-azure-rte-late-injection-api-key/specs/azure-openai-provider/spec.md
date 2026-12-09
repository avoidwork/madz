# azure-openai-provider — Spec Delta

## MODIFIED Requirements

### Requirement: Azure provider factory builds AzureChatOpenAI
The system SHALL provide a factory that builds an `AzureChatOpenAI` instance for `type: "azure-openai"`, reading `AZURE_OPENAI_API_KEY`, `AZURE_OPENAI_ENDPOINT` (or `AZURE_OPENAI_API_INSTANCE_NAME`), `AZURE_OPENAI_API_DEPLOYMENT_NAME`, and optional `AZURE_OPENAI_API_VERSION` from `process.env`. When RTE late injection is active, the factory SHALL NOT require `AZURE_OPENAI_API_KEY` and SHALL use a non-secret placeholder key so the request is sent bare for the RTE to decorate.

#### Scenario: Factory returns AzureChatOpenAI
- **WHEN** `createAzureChatModel` is called with a valid `azure-openai` config and the required env vars are set
- **THEN** it returns an `AzureChatOpenAI` instance

#### Scenario: Endpoint resolved from AZURE_OPENAI_ENDPOINT
- **WHEN** `AZURE_OPENAI_ENDPOINT` is set
- **THEN** the factory uses it as the Azure endpoint

#### Scenario: Endpoint derived from AZURE_OPENAI_API_INSTANCE_NAME
- **WHEN** `AZURE_OPENAI_ENDPOINT` is unset but `AZURE_OPENAI_API_INSTANCE_NAME` is set
- **THEN** the factory derives the endpoint as `https://<instance>.openai.azure.com`

#### Scenario: Deployment name is the model
- **WHEN** the config `model` is set and `AZURE_OPENAI_API_DEPLOYMENT_NAME` is set
- **THEN** the factory uses the deployment name as the model

#### Scenario: Missing API key throws a clear error
- **WHEN** `AZURE_OPENAI_API_KEY` is unset and RTE late injection is not active
- **THEN** the factory throws an error naming `AZURE_OPENAI_API_KEY`

#### Scenario: Missing API key is tolerated under RTE late injection
- **WHEN** `AZURE_OPENAI_API_KEY` is unset and RTE late injection is active
- **THEN** the factory returns an `AzureChatOpenAI` instance using a non-secret placeholder key, and the request is sent bare for the RTE to decorate

#### Scenario: Real API key is honored under RTE late injection
- **WHEN** `AZURE_OPENAI_API_KEY` is set and RTE late injection is active
- **THEN** the factory uses the real key rather than the placeholder

#### Scenario: Missing endpoint throws a clear error
- **WHEN** both `AZURE_OPENAI_ENDPOINT` and `AZURE_OPENAI_API_INSTANCE_NAME` are unset
- **THEN** the factory throws an error naming the missing variable, including when RTE late injection is active

#### Scenario: Missing deployment name throws a clear error
- **WHEN** `AZURE_OPENAI_API_DEPLOYMENT_NAME` is unset
- **THEN** the factory throws an error naming `AZURE_OPENAI_API_DEPLOYMENT_NAME`