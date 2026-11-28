(function () {
"use strict";

const chat = document.querySelector("[data-ai-chat]");

if (chat) {
    const button = chat.querySelector(".ai-fab");
    const panel = chat.querySelector(".ai-panel");
    const closeButton = chat.querySelector("[data-ai-close]");
    const form = chat.querySelector(".ai-form");
    const input = form.querySelector("textarea");
    const sendButton = form.querySelector(".ai-send");
    const messages = chat.querySelector(".ai-messages");

    let conversationId = null;

    function showChat(isOpen) {
        panel.hidden = !isOpen;
        button.setAttribute("aria-expanded", String(isOpen));
        chat.classList.toggle("is-open", isOpen);

        if (isOpen) {
            input.focus();
        }
    }

    function showMessage(sender, text) {
        const line = document.createElement("p");
        line.textContent = `${sender}: ${text}`;
        messages.appendChild(line);
        messages.scrollTop = messages.scrollHeight;
    }

    window.OrangeAI = Object.freeze({ open: () => showChat(true) });

    button.addEventListener("click", () => {
        showChat(panel.hidden);
    });

    closeButton.addEventListener("click", () => {
        showChat(false);
        button.focus();
    });

    form.addEventListener("submit", async (event) => {
        event.preventDefault();

        const message = input.value.trim();
        if (!message || sendButton.disabled) {
            return;
        }

        showMessage("أنت", message);
        input.value = "";
        sendButton.disabled = true;

        try {
            const response = await fetch(chat.dataset.sendUrl, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "RequestVerificationToken": chat.dataset.csrf
                },
                body: JSON.stringify({
                    conversationId,
                    message,
                    page: chat.dataset.page
                })
            });

            const reply = await response.json();

            if (Number.isInteger(reply.conversationId)) {
                conversationId = reply.conversationId;
            }

            if (!response.ok) {
                throw new Error(reply.error || "تعذّر إرسال الرسالة.");
            }

            showMessage("Orange AI", reply.reply);
        } catch (error) {
            showMessage("خطأ", error.message);
            input.value = message;
        } finally {
            sendButton.disabled = false;
            input.focus();
        }
    });
}
})();
