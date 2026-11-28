import { useSearchParams } from "react-router-dom";
import { ExternalLink, SquarePen } from "lucide-react";
import PageHeader from "../../components/PageHeader";
import { Button } from "../../components/ui/controls";
import ChatAssistant from "../../components/chat/ChatAssistant";
import { useChatContext } from "../../components/chat/chatContext";

// The assistant as a screen of its own, laid out like a chat app. "Open in its own window" pops it
// out beside the queue; that window (?window=1) drops the top bar and gives the chat the height.
export default function Assistant() {
  const [params] = useSearchParams();
  const popout = params.has("window");
  const chat = useChatContext();

  const openWindow = () => {
    window.open("/assistant?window=1", "help-desk-assistant", "popup,width=560,height=860");
  };

  return (
    <>
      <PageHeader
        title="Assistant"
        context="Answers questions about tickets, proposals and the team. It can read them but never changes anything."
        actions={(
          <>
            <Button variant="ghost" icon={SquarePen} onClick={chat.newConversation} disabled={chat.turns.length === 0 || chat.busy}>
              New conversation
            </Button>
            {!popout && <Button icon={ExternalLink} onClick={openWindow}>Open in its own window</Button>}
          </>
        )}
      />
      {/* The shell (AppShell `fill`) makes the page exactly as tall as the window, so the
          conversation takes whatever height is left under the header. */}
      <ChatAssistant className="flex-1" />
    </>
  );
}
