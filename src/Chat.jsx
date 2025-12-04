import React, { useState, useEffect } from "react";
import { ChatClient } from "@azure/communication-chat";
import { AzureCommunicationTokenCredential } from "@azure/communication-common";
import {
  Container,
  Row,
  Col,
  Card,
  CardBody,
  CardTitle,
  Input,
  Button,
  ListGroup,
  ListGroupItem,
  Spinner,
  Alert,
  InputGroup,
} from "reactstrap";

// Función simple para decodificar JWT sin dependencias externas
const parseJwt = (token) => {
  try {
    if (!token || !token.includes('.')) return null;
    const base64Url = token.split(".")[1];
    if (!base64Url) return null;

    let base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
    // Añadir padding si es necesario
    while (base64.length % 4) {
      base64 += '=';
    }

    const jsonPayload = decodeURIComponent(
      window
        .atob(base64)
        .split("")
        .map(function (c) {
          return "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2);
        })
        .join("")
    );
    return JSON.parse(jsonPayload);
  } catch (e) {
    console.warn("Error al decodificar token:", e);
    return null;
  }
};

const Chat = () => {
  // Configuración inicial
  const ENDPOINT_URL = "https://poc-azure-chat.unitedstates.communication.azure.com";
  const [token, setToken] = useState("");
  const [displayName, setDisplayName] = useState("Usuario");
  const [threadId, setThreadId] = useState("");
  const [partnerId, setPartnerId] = useState("");

  // Estado de la aplicación
  const [chatClient, setChatClient] = useState(null);
  const [chatThreadClient, setChatThreadClient] = useState(null);
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState("");
  const [isConnected, setIsConnected] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  // Estado para gestión de participantes
  const [myUserId, setMyUserId] = useState("");
  const [newParticipantId, setNewParticipantId] = useState("");
  const [addParticipantStatus, setAddParticipantStatus] = useState("");

  // Decodificar token cuando cambia para mostrar el ID
  useEffect(() => {
    if (token) {
      const decoded = parseJwt(token);
      console.log("Token decodificado:", decoded);
      // El ID de usuario de ACS suele estar en 'skid'
      if (decoded) {
        // Intentar obtener el ID de varias propiedades comunes
        let userId = decoded.skid || decoded.skypeid || decoded.sub || decoded.oid;
        
        // Corrección: Algunos tokens devuelven el ID como 'acs:...' pero el SDK requiere '8:acs:...'
        if (userId && typeof userId === 'string') {
            if (userId.startsWith('acs:') && !userId.startsWith('8:')) {
                userId = `8:${userId}`;
            }
        }

        if (userId) {
            setMyUserId(userId);
        } else {
            console.warn("No se encontró ID en el token (skid/skypeid/sub/oid faltantes)");
        }
      } else {
        setMyUserId("");
      }
    } else {
      setMyUserId("");
    }
  }, [token]);

  // Inicializar el cliente de chat
  const initChat = async () => {
    if (!token || !displayName) {
      setError("Por favor completa el Token y Nombre.");
      return;
    }
    setIsLoading(true);
    setError("");

    try {
      const credential = new AzureCommunicationTokenCredential(token);
      const client = new ChatClient(ENDPOINT_URL, credential);

      // Iniciar notificaciones en tiempo real
      await client.startRealtimeNotifications();
      
      // Suscribirse a eventos de mensajes recibidos
      client.on("chatMessageReceived", (e) => {
        console.log("Mensaje recibido:", e);
        // Verificar si el mensaje pertenece al hilo actual
        if (e.threadId === threadId || e.threadId === currentThreadId) {
            const incomingMessage = {
                id: e.id,
                content: e.message,
                senderDisplayName: e.senderDisplayName,
                createdOn: new Date(e.createdOn),
                type: e.type
            };
            setMessages(prev => {
                // Evitar duplicados
                if (prev.some(m => m.id === incomingMessage.id)) return prev;
                return [...prev, incomingMessage];
            });
        }
      });

      setChatClient(client);

      let threadClient;
      // Usar una variable local para asegurar que tenemos el ID correcto en el closure del evento
      let activeThreadId = threadId;

      if (activeThreadId) {
        threadClient = client.getChatThreadClient(activeThreadId);
      } else {
        let threadCreatedOrFound = false;

        // 1. Si hay partnerId, crear thread con ese participante
        if (partnerId) {
            try {
                const pId = partnerId.startsWith('acs:') ? `8:${partnerId}` : partnerId;
                const createChatThreadRequest = { topic: "PoC Chat Azure" };
                const createChatThreadOptions = { 
                    participants: [{
                        id: { communicationUserId: pId },
                        displayName: "Compañero"
                    }] 
                };
                const createChatThreadResult = await client.createChatThread(
                    createChatThreadRequest,
                    createChatThreadOptions
                );
                activeThreadId = createChatThreadResult.chatThread.id;
                threadCreatedOrFound = true;
            } catch (e) {
                console.error("Error creando thread con partner:", e);
            }
        }

        // 2. Si no se creó, buscar threads existentes (Auto-join para User 2)
        if (!threadCreatedOrFound) {
            try {
                const threadsIterator = client.listChatThreads();
                for await (const thread of threadsIterator) {
                    if (!thread.deletedOn) {
                        activeThreadId = thread.id;
                        threadCreatedOrFound = true;
                        break; 
                    }
                }
            } catch (e) {
                console.warn("Error listando threads:", e);
            }
        }

        // 3. Fallback: Crear thread vacío
        if (!activeThreadId) {
            try {
                const createChatThreadRequest = { topic: "PoC Chat Azure" };
                const createChatThreadOptions = { participants: [] };
                const createChatThreadResult = await client.createChatThread(
                    createChatThreadRequest,
                    createChatThreadOptions
                );
                activeThreadId = createChatThreadResult.chatThread.id;
            } catch (createError) {
                console.error("Error creando thread:", createError);
                throw new Error(
                    "No se pudo crear el chat. Asegúrate de tener permisos o usa un Thread ID existente."
                );
            }
        }

        setThreadId(activeThreadId);
        threadClient = client.getChatThreadClient(activeThreadId);
        
        // Actualizar currentThreadId para el listener
        currentThreadId = activeThreadId;
      }

      setChatThreadClient(threadClient);

      // Cargar historial
      try {
        const messagesIterator = threadClient.listMessages();
        const history = [];
        for await (const message of messagesIterator) {
          if (message.type === "text" || message.type === "html") {
            history.push(message);
          }
        }
        setMessages(history.reverse());
      } catch (e) {
        console.warn(
          "No se pudo cargar el historial inmediatamente (posiblemente permisos):",
          e
        );
      }

      setIsConnected(true);
    } catch (err) {
      console.error(err);
      setError("Error al conectar: " + err.message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSendMessage = async () => {
    if (!chatThreadClient || !newMessage.trim()) return;

    try {
      const sendMessageRequest = { content: newMessage };
      await chatThreadClient.sendMessage(sendMessageRequest);
      setNewMessage("");
    } catch (err) {
      console.error("Error enviando mensaje:", err);
      setError("Error enviando mensaje");
    }
  };

  const handleAddParticipant = async () => {
    if (!chatThreadClient || !newParticipantId) return;
    setAddParticipantStatus("Agregando...");
    try {
      const participant = {
        id: { communicationUserId: newParticipantId.trim() },
        displayName: "Nuevo Usuario",
      };
      await chatThreadClient.addParticipants({ participants: [participant] });
      setAddParticipantStatus("Usuario agregado con éxito!");
      setNewParticipantId("");
      setTimeout(() => setAddParticipantStatus(""), 3000);
    } catch (err) {
      console.error("Error agregando participante:", err);
      setAddParticipantStatus("Error al agregar: " + err.message);
    }
  };

  return (
    <Container className="py-5">
      <Row className="justify-content-center">
        <Card className="shadow">
          <CardBody>
            <CardTitle tag="h3" className="text-center mb-4">
              Azure Communication Services Chat
            </CardTitle>

            {!isConnected ? (
              <div className="configuration-form">
                <Alert color="info">
                  <small>
                    Ingresa tus credenciales de Azure Communication Services.
                  </small>
                </Alert>
                <Input
                  type="text"
                  placeholder="User Access Token"
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  className="mb-2"
                />
                {myUserId && (
                  <div className="mb-2 p-2 bg-light border rounded d-flex justify-content-between align-items-center">
                    <small
                      className="text-muted text-truncate"
                      style={{ maxWidth: "80%" }}
                    >
                      Mi ID: {myUserId}
                    </small>
                    <Button
                      size="sm"
                      color="link"
                      className="p-0"
                      onClick={() => navigator.clipboard.writeText(myUserId)}
                    >
                      Copiar
                    </Button>
                  </div>
                )}
                <Input
                  type="text"
                  placeholder="Tu Nombre"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="mb-2"
                />
                <Input
                  type="text"
                  placeholder="Thread ID (Opcional - Vacío para crear nuevo)"
                  value={threadId}
                  onChange={(e) => setThreadId(e.target.value)}
                  className="mb-2"
                />
                <Input
                  type="text"
                  placeholder="ID del Usuario a contactar (Opcional)"
                  value={partnerId}
                  onChange={(e) => setPartnerId(e.target.value)}
                  className="mb-3"
                />

                {error && <Alert color="danger">{error}</Alert>}

                <Button
                  color="primary"
                  block
                  onClick={initChat}
                  disabled={isLoading}
                >
                  {isLoading ? <Spinner size="sm" /> : "Conectar"}
                </Button>
              </div>
            ) : (
              <div className="chat-interface">
                <Alert color="success" className="mb-3">
                  <div className="d-flex justify-content-between align-items-center mb-2">
                    <span>
                      Conectado como <strong>{displayName}</strong>
                    </span>
                    <Button
                      size="sm"
                      color="outline-secondary"
                      onClick={() => {
                        navigator.clipboard.writeText(threadId);
                        alert("Thread ID copiado");
                      }}
                    >
                      Copiar Thread ID
                    </Button>
                  </div>
                  {myUserId && (
                    <div className="d-flex justify-content-between align-items-center bg-white p-2 rounded border">
                      <span
                        className="text-truncate small"
                        style={{ maxWidth: "70%" }}
                      >
                        <strong>Mi ID:</strong> {myUserId}
                      </span>
                      <Button
                        size="sm"
                        color="link"
                        className="p-0 text-decoration-none"
                        onClick={() => {
                          navigator.clipboard.writeText(myUserId);
                          alert("User ID copiado");
                        }}
                      >
                        Copiar Mi ID
                      </Button>
                    </div>
                  )}
                </Alert>

                <div className="mb-3 p-3 border rounded bg-light">
                  <small className="d-block mb-2 fw-bold text-secondary">
                    Invitar a otro usuario al chat:
                  </small>
                  <InputGroup size="sm">
                    <Input
                      placeholder="Pega aquí el ID del otro usuario (8:acs:...)"
                      value={newParticipantId}
                      onChange={(e) => setNewParticipantId(e.target.value)}
                    />
                    <Button color="secondary" onClick={handleAddParticipant}>
                      Añadir
                    </Button>
                  </InputGroup>
                  {addParticipantStatus && (
                    <small
                      className={`d-block mt-1 ${
                        addParticipantStatus.includes("Error")
                          ? "text-danger"
                          : "text-success"
                      }`}
                    >
                      {addParticipantStatus}
                    </small>
                  )}
                </div>

                <div
                  className="messages-list border rounded p-3 mb-3"
                  style={{
                    height: "350px",
                    overflowY: "auto",
                    background: "#f8f9fa",
                  }}
                >
                  {messages.length === 0 && (
                    <p className="text-muted text-center mt-5">
                      No hay mensajes aún.
                    </p>
                  )}
                  <ListGroup flush>
                    {messages.map((msg) => (
                      <ListGroupItem
                        key={msg.id}
                        className="bg-transparent border-0 px-0 py-1"
                      >
                        <div
                          className={`d-flex flex-column ${
                            msg.senderDisplayName === displayName
                              ? "align-items-end"
                              : "align-items-start"
                          }`}
                        >
                          <small
                            className="text-muted mb-1"
                            style={{ fontSize: "0.75rem" }}
                          >
                            {msg.senderDisplayName || "Desconocido"}
                          </small>
                          <div
                            className={`p-2 rounded ${
                              msg.senderDisplayName === displayName
                                ? "bg-primary text-white"
                                : "bg-white border"
                            }`}
                            style={{ maxWidth: "85%", wordBreak: "break-word" }}
                          >
                            {msg.content}
                          </div>
                          <small
                            className="text-muted mt-1"
                            style={{ fontSize: "0.65rem" }}
                          >
                            {msg.createdOn
                              ? new Date(msg.createdOn).toLocaleTimeString()
                              : ""}
                          </small>
                        </div>
                      </ListGroupItem>
                    ))}
                  </ListGroup>
                </div>

                <div className="d-flex gap-2">
                  <Input
                    type="text"
                    value={newMessage}
                    onChange={(e) => setNewMessage(e.target.value)}
                    onKeyPress={(e) => e.key === "Enter" && handleSendMessage()}
                    placeholder="Escribe un mensaje..."
                  />
                  <Button color="primary" onClick={handleSendMessage}>
                    Enviar
                  </Button>
                </div>
              </div>
            )}
          </CardBody>
        </Card>
      </Row>
    </Container>
  );
};

export default Chat;
