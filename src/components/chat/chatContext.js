import { createContext, useContext } from "react";

// The assistant's conversation, held by the app shell (ChatProvider) so it survives moving
// between screens. A pop-out window is its own document and starts its own conversation.
export const ChatContext = createContext(null);

export function useChatContext() {
  const chat = useContext(ChatContext);
  if (!chat) throw new Error("useChatContext must be used inside ChatProvider");
  return chat;
}
