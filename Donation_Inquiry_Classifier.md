# Donation Inquiry Classifier

This repository contains an automated email triage workflow built with
n8n for the Plattner Foundation. The workflow classifies
incoming donation inquiry emails using OpenAI GPT model and routes them
appropriately. It is designed as a proof-of-concept to reduce manual
email triage, sending auto-responses to new grant applications and
logging other inquiries.

# Prerequisites

-   **Azure Account** with permissions to create App Service resources.

-   **Docker Hub Image**: The official n8n Docker image
    (n8nio/n8n:latest) will be used for deployment.

-   **Gmail Account** with IMAP access enabled. If the account has 2FA,
    generate a Gmail *App Password* for IMAP/SMTP access (don't use your
    regular password).

-   **OpenAI API Key**: A secret key from OpenAI.

# Architectural Choices

-   **n8n on Azure App Service**: The n8n workflow is hosted on an Azure
    App Service (Container) instance. **Azure App Service was chosen**
    to leverage a managed platform. This choice avoids the overhead of
    managing an Azure VM -- the n8n Docker image can be deployed
    quickly, and Azure handles scaling, SSL, and environment
    configuration. The instance is secured (using n8n\'s basic
    authentication environment variables) to ensure only authorized
    access to the workflow UI.
-   **Email Integration (IMAP/SMTP)**: We use Gmail for both receiving
    and sending emails. Gmail's IMAP is used to **trigger** the workflow
    on new emails, and Gmail's SMTP (or any SMTP service) sends the
    auto-reply. The workflow is not tied to Gmail specifically -- any
    IMAP-compatible inbox and SMTP service can be configured in n8n with
    the appropriate credentials.
-   **OpenAI GPT Model for Classification**: The solution uses OpenAI's
    GPT model (via n8n's OpenAI node) to interpret email content. This
    AI-driven approach was chosen to reliably classify the email intent
    into the required categories and extract key entities (Organization
    Name, Contact Person, Project Title). Using OpenAI's API allowed us
    to implement intelligent parsing without developing a custom NLP
    model from scratch, aligning with the case study's requirement for
    an LLM integration. We set a conservative `maxTokens` limit for the
    model's response to minimize cost.

# Workflow Overview

The **Donation Inquiry Classifier** workflow consists of the following
main components:

-   **Trigger -- Email (IMAP)**: The workflow starts with an **Email
    Trigger (IMAP)** node connected to a Gmail inbox. It is configured
    to watch for new messages (unread emails) in the inbox. Each new
    email (subject and plaintext body) will initiate the workflow. The
    IMAP node is set with `trackLastMessageId``: true` to ensure it only
    processes each email once.
-   **AI Classification -- OpenAI GPT**: When an email is received, the
    workflow passes the email Subject and Body into an OpenAI GPT model
    for analysis. We use n8n's Basic LLM Chain node, which combines a
    system prompt and the email text, and an OpenAI Chat Model node
    (configured to use GPT-4 by default). The prompt explicitly
    instructs the AI to:
    -   Classify the email's intent into one of four categories:
        `"New Application"`, `"Status Update"`, `"General Question"`, or
        `"Irrelevant"`.
    -   Extract the **Organization Name**, **Contact Person**, and
        **Project Title** if mentioned in the email.
    -   **Respond only in JSON format** with keys: `category`,
        `organization`, `contact`, `project`.
-   **JSON Parsing -- Cleanup Code**: The raw output from the AI is
    expected to be JSON, but to be safe, we include a **Code** node that
    cleans and parses this output. This node removes any extraneous text
    or formatting (like markdown code fences or accidental quotes) and
    then converts the string into a JavaScript object. If the AI's
    response isn't valid JSON even after cleanup, the workflow throws an
    error for debugging.
-   **Routing -- IF Switch**: An **IF** node checks the `category` field
    from the AI's output:
    -   If `category == "New Application"` (True branch): The workflow
        proceeds to send an **auto-reply email** to the sender.
    -   If `category` is anything else (False branch: `"Status Update"`,
        `"General Question"`, or `"Irrelevant"`): The workflow skips the
        auto-reply and instead logs the classification result for
        record-keeping.
-   **Action -- Auto-reply Email**: For **New Application** inquiries, a
    **Send Email** node sends a templated response to the sender. The
    reply thanks the applicant, acknowledges receipt of their
    application, and provides a link to the foundation's official
    application portal. It also references the project title from the
    email (or a generic phrase if not found) in the message.Also clickable link.
-   **Logging**: For non-application emails, a final **Code** node
    simply logs the category (and the parsed JSON) to the console.

# Setup and Run Instructions

## Step 1: Deploying n8n on Azure App Service

1.  **Resource Group** -- In Azure Portal, create a new Resource Group
    to group all related resources.
2.  **App Service Plan** -- Create an App Service Plan suitable for
    containers. For a proof-of-concept, a Linux Basic B1 tier is
    sufficient (this provides a small VM for your container). Ensure the
    region is close to you for low latency.
3.  **Web App for Containers** -- Create a new Web App, choose *Docker
    Container* as the publish option (Linux OS). Under **Container
    Settings**, select "Docker Hub -- Public". Use the image name
    n8nio/n8n:latest . For Server URL, use the default (Docker
    Hub).

## Step 2: Configure Environment Settings

Before running n8n, we must set critical environment variables in Azure
for n8n configuration:

1.  **Stop the App** -- Once the Web App is created, go to its Overview
    in Azure Portal and click **Stop** (this allows adding env vars
    before the container starts).
2.  **Environment Variables** -- In the Web App's Settings, open
    **Configuration** \> **Application Settings**. Add the following
    variables (name → value):
    -  N8N_ENCRYPTION_KEY: A long, random key used by n8n to encrypt all credentials in the internal database. Do not lose this key.
    -  N8N_BASIC_AUTH_ACTIVE: Set to true to enforce login protection on the n8n editor UI.
    -  N8N_BASIC_AUTH_USER: The username used to log into the n8n web UI.
    -  N8N_BASIC_AUTH_PASSWORD: Password for the n8n web UI.
    -  WEBSITES_ENABLE_APP_SERVICE_STORAGE: Must be set to true so n8n can store files locally.
    -  WEBSITES_PORT: Must be set to 5678 (internal port used by the n8n Docker image).

3.  **Apply and Restart** -- Save the application settings and click
    **Apply**. After saving, **start** the Web App again. The first
    start with a new container and configuration may take a few minutes
    (it pulls the Docker image and initializes n8n). Once running,
    navigate to https://your-app-name.azurewebsites.net and you should
    see the n8n UI.

## STEP 3: deploy and run workflow in n8n

1.  **Import the Workflow**: In the n8n editor, import the workflow
    JSON:
    -   Download or copy the `Donation Inquiry Classifier.json`
        > (provided in this repo).

    -   In n8n, click **Import**, paste the JSON, or upload the file.
        > The workflow \"Donation Inquiry Classifier\" should appear
        > with all nodes and connections as described.
2.  **Configure Email Credentials**:
    -   IMAP (Gmail for Trigger): Set up an IMAP credential in n8n for
        > your Gmail account (or whichever email you want to monitor).
        > In n8n's Credentials section, create a new IMAP Email
        > credential with the following:

    ```{=html}
    <!-- -->
    ```
    -   Host: `imap.gmail.com`, Port: `993`, SSL: true.
    -   User: your Gmail email (e.g., `yourname@gmail.com`).
    -   Password: your Gmail password or an App Password. (If your
        account has 2FA or Gmail blocks basic auth, generate an App
        Password for mail access).
    -   Edit the Email Trigger (IMAP) node in the workflow and select
        the IMAP credential you just created.
        -   SMTP (for Sending Email): Similarly, create an SMTP
            > credential in n8n for sending emails. For Gmail's SMTP:

    ```{=html}
    <!-- -->
    ```
    -   Host: `smtp.gmail.com`, Port: `587`, Secure: false (TLS on port
        587).
    -   User: your Gmail email, Password: your Gmail App Password.
    -   In the Send Email node (labeled \"Send email\"), select the SMTP
        credential. Update the `fromEmail` field if necessary.
        Currently, it's formatted as
        `Plattner Foundation <your_email@gmail.com>` -- you can replace
        the name or email with the appropriate sender details.
3.  **Configure OpenAI API Credential**:
    -   Sign up for an OpenAI API key (if you haven't) and copy your API
        > key.

    -   In n8n, create a credential for **OpenAI API** with your key.

    -   In the **OpenAI Chat Model** node of the workflow, select your
        > OpenAI credential. Ensure the model is set to one you have
        > access to.
4.  **Activate and Run**:

> Turn on (activate) the workflow by toggling the **Active** switch in
> the n8n editor. This allows the trigger to start polling the email
> inbox for new messages.

## Explanation of Custom JSON-Parsing Code

(Used in the Code Node after the OpenAI LLM)

The LLM (OpenAI GPT model) is instructed to output pure JSON, but in
real workflows AI responses may still contain:

\- Markdown fences (\`\`\`json ... \`\`\`)

\- Prefixes such as \"json\"

\- Escaped characters like \"

\- Entire JSON wrapped in quotes

\- Extra whitespace or formatting

If we try to parse such output directly, JSON.parse() fails --- breaking
the workflow.

Therefore, we use a sanitizing step to convert "almost JSON" into valid
JSON.

The custom code performs five things:

1\. \*\*Read the raw LLM output\*\*

\`\`\`

let aiText = \$json.text;

\`\`\`

2\. \*\*Remove common unwanted prefixes\*\*

\`\`\`

aiText = aiText

.replace(/\^\"?json/i, \"\")

.replace(/\^\"?\`\`\`json/i, \"\")

.replace(/\`\`\`\$/, \"\")

.trim();

\`\`\`

3\. \*\*Remove surrounding quotes\*\*

\`\`\`

if (aiText.startsWith(\'\"\') && aiText.endsWith(\'\"\')) {

aiText = aiText.slice(1, -1);

}

\`\`\`

4\. \*\*Fix escaped quotes\*\*

\`\`\`

aiText = aiText.replace(/\\\"/g, \'\"\');

\`\`\`

5\. \*\*Safely parse the cleaned string\*\*

\`\`\`

let classification;

try {

classification = JSON.parse(aiText);

} catch (error) {

throw new Error(\"CLEANED AI output but still invalid JSON: \" +
aiText);

}

\`\`\`

6\. \*\*Output a proper JSON object\*\*

\`\`\`

return {

json: classification

};

\`\`\`

This ensures downstream nodes (IF, Send Email, logging) receive a real
JSON object, not a string.

## 

## Assumptions

-   **Email Content**: We assume the incoming emails are in English and
    contain enough context for the AI to classify correctly. The AI is
    expected to pick up on cues in the subject/body to determine the
    category and find entity names if present.
-   **AI Output Format**: We rely on the AI to follow instructions and
    output a JSON structure with the specified keys. Our parsing logic
    assumes the model's response is *almost* JSON and just needs minor
    cleaning. In case of deviation, the cleaning covers common
    formatting issues. We assume the keys `category`, `organization`,
    `contact`, `project` will always be present in the output (even if
    the values might be empty strings or `null` when not applicable).
