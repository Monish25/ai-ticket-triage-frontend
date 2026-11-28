import { ChatContext } from "./chatContext";
import { useChat } from "./useChat";

export default function ChatProvider({ children }) {
  const chat = useChat();
  return <ChatContext.Provider value={chat}>{children}</ChatContext.Provider>;
}
