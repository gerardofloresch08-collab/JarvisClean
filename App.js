/**
 * JarvisApp - Personal AI Assistant
 * Built with React Native + Expo
 * Powered by Claude (Anthropic) via Replit AI Integrations
 *
 * This file contains the full app code in a single file for reference.
 * Original project: https://github.com/gerardofloresch08-collab/JarvisApp
 */

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  Alert,
  FlatList,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  useColorScheme,
  View,
} from "react-native";
import { NavigationContainer } from "@react-navigation/native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Haptics from "expo-haptics";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";

// ─────────────────────────────────────────────
// COLORS
// ─────────────────────────────────────────────

const colors = {
  light: {
    background: "#F2F2F7", foreground: "#1C1C1E", card: "#FFFFFF",
    primary: "#0A84FF", secondary: "#E5E5EA", muted: "#E5E5EA",
    mutedForeground: "#8E8E93", accent: "#30D158", border: "#C6C6C8",
    userBubble: "#0A84FF", aiBubble: "#FFFFFF",
  },
  dark: {
    background: "#000000", foreground: "#F2F2F7", card: "#1C1C1E",
    primary: "#0A84FF", secondary: "#2C2C2E", muted: "#2C2C2E",
    mutedForeground: "#8E8E93", accent: "#30D158", border: "#38383A",
    userBubble: "#0A84FF", aiBubble: "#2C2C2E",
  },
};

function useColors() {
  const scheme = useColorScheme();
  return scheme === "dark" ? colors.dark : colors.light;
}

// ─────────────────────────────────────────────
// JARVIS CONTEXT
// ─────────────────────────────────────────────

const JarvisContext = createContext(null);

const QUICK_ACTIONS = [
  { id: "1", label: "Weather", prompt: "What's the weather like today? Give me a brief summary.", icon: "cloud" },
  { id: "2", label: "Schedule", prompt: "Help me plan my day productively.", icon: "calendar" },
  { id: "3", label: "Ideas", prompt: "Give me 3 creative ideas I can do today.", icon: "bulb" },
  { id: "4", label: "Focus", prompt: "I need to focus. Give me one powerful productivity tip.", icon: "flash" },
];

const STORAGE_KEYS = { messages: "jarvis_messages", reminders: "jarvis_reminders" };

// Replace with your actual API URL
const API_BASE = "https://YOUR_API_DOMAIN";

function makeId() {
  return Date.now().toString() + Math.random().toString(36).substr(2, 9);
}

async function callClaudeAPI(history) {
  const response = await fetch(`${API_BASE}/api/jarvis/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages: history }),
  });
  if (!response.ok) throw new Error(`API error: ${response.status}`);
  const data = await response.json();
  return data.content;
}

function JarvisProvider({ children }) {
  const [messages, setMessages] = useState([]);
  const [reminders, setReminders] = useState([]);
  const [isTyping, setIsTyping] = useState(false);
  const messagesRef = useRef([]);

  useEffect(() => { messagesRef.current = messages; }, [messages]);

  useEffect(() => {
    (async () => {
      try {
        const [storedMessages, storedReminders] = await Promise.all([
          AsyncStorage.getItem(STORAGE_KEYS.messages),
          AsyncStorage.getItem(STORAGE_KEYS.reminders),
        ]);
        if (storedMessages) {
          const parsed = JSON.parse(storedMessages);
          const hydrated = parsed.map((m) => ({ ...m, timestamp: new Date(m.timestamp) }));
          setMessages(hydrated);
          messagesRef.current = hydrated;
        } else {
          const welcome = [{
            id: "welcome", role: "assistant",
            content: "Hello! I'm Jarvis, your personal AI assistant powered by Claude. How can I help you today?",
            timestamp: new Date(),
          }];
          setMessages(welcome);
          messagesRef.current = welcome;
        }
        if (storedReminders) {
          const parsed = JSON.parse(storedReminders);
          setReminders(parsed.map((r) => ({ ...r, createdAt: new Date(r.createdAt) })));
        }
      } catch {}
    })();
  }, []);

  useEffect(() => {
    if (messages.length === 0) return;
    AsyncStorage.setItem(STORAGE_KEYS.messages, JSON.stringify(messages)).catch(() => {});
  }, [messages]);

  useEffect(() => {
    AsyncStorage.setItem(STORAGE_KEYS.reminders, JSON.stringify(reminders)).catch(() => {});
  }, [reminders]);

  const addMessage = useCallback(async (content) => {
    const userMsg = { id: makeId(), role: "user", content, timestamp: new Date() };
    const updatedMessages = [...messagesRef.current, userMsg];
    setMessages(updatedMessages);
    messagesRef.current = updatedMessages;
    setIsTyping(true);
    const history = updatedMessages.slice(-20).map((m) => ({ role: m.role, content: m.content }));
    try {
      const aiContent = await callClaudeAPI(history);
      const aiMsg = { id: makeId(), role: "assistant", content: aiContent, timestamp: new Date() };
      const withAI = [...messagesRef.current, aiMsg];
      setMessages(withAI);
      messagesRef.current = withAI;
    } catch {
      const errMsg = {
        id: makeId(), role: "assistant",
        content: "I'm having trouble connecting right now. Please try again in a moment.",
        timestamp: new Date(),
      };
      const withErr = [...messagesRef.current, errMsg];
      setMessages(withErr);
      messagesRef.current = withErr;
    } finally {
      setIsTyping(false); }
  }, []);

  const clearMessages = useCallback(() => {
    setIsTyping(false);
    const welcome = {
      id: "welcome-" + makeId(), role: "assistant",
      content: "Conversation cleared. What would you like to talk about?",
      timestamp: new Date(),
    };
    const reset = [welcome];
    setMessages(reset);
    messagesRef.current = reset;
  }, []);

  const addReminder = useCallback((title, time) => {
    const reminder = { id: makeId(), title, time, completed: false, createdAt: new Date() };
    setReminders((prev) => [reminder, ...prev]);
  }, []);

  const toggleReminder = useCallback((id) => {
    setReminders((prev) => prev.map((r) => (r.id === id ? { ...r, completed: !r.completed } : r)));
  }, []);

  const deleteReminder = useCallback((id) => {
    setReminders((prev) => prev.filter((r) => r.id !== id));
  }, []);

  return (
    <JarvisContext.Provider value={{
      messages, reminders, isTyping,
      addMessage, clearMessages,
      addReminder, toggleReminder, deleteReminder,
      quickActions: QUICK_ACTIONS,
    }}>
      {children}
    </JarvisContext.Provider>
  );
}

function useJarvis() {
  const ctx = useContext(JarvisContext);
  if (!ctx) throw new Error("useJarvis must be used within JarvisProvider");
  return ctx;
}

// ─────────────────────────────────────────────
// COMPONENTS
// ─────────────────────────────────────────────

function ChatBubble({ message }) {
  const colors = useColors();
  const isUser = message.role === "user";
  return (
    <View style={[{ paddingHorizontal: 16, marginVertical: 3, alignItems: isUser ? "flex-end" : "flex-start" }]}>
      <View style={[{
        maxWidth: "80%", borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10,
        backgroundColor: isUser ? colors.userBubble : colors.aiBubble,
        borderWidth: isUser ? 0 : StyleSheet.hairlineWidth, borderColor: colors.border,
      }]}>
        <Text style={{ fontSize: 15, lineHeight: 21, color: isUser ? "#fff" : colors.foreground }}>
          {message.content}
        </Text>
      </View>
    </View>
  );
}

function TypingIndicator() {
  const colors = useColors();
  return (
    <View style={{
      marginHorizontal: 16, marginVertical: 3, alignSelf: "flex-start",
      borderRadius: 18, paddingHorizontal: 16, paddingVertical: 10,
      backgroundColor: colors.aiBubble, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border,
    }}>
      <Text style={{ color: colors.mutedForeground, fontSize: 20, letterSpacing: 4 }}>•••</Text>
    </View>
  );
}

function QuickActionChip({ action, onPress }) {
  const colors = useColors();
  return (
    <Pressable
      onPress={() => onPress(action.prompt)}
      style={{
        flexDirection: "row", alignItems: "center", borderRadius: 20,
        paddingHorizontal: 12, paddingVertical: 7, borderWidth: 1,
        gap: 6, backgroundColor: colors.card, borderColor: colors.border,
      }}
    >
      <Ionicons name={action.icon} size={14} color={colors.primary} />
      <Text style={{ fontSize: 13, color: colors.foreground }}>{action.label}</Text>
    </Pressable>
  );
}

function ReminderCard({ reminder, onToggle, onDelete }) {
  const colors = useColors();
  return (
    <View style={{
      flexDirection: "row", alignItems: "center", borderRadius: 12, borderWidth: 1,
      padding: 14, marginBottom: 10, gap: 12,
      backgroundColor: colors.card, borderColor: colors.border,
    }}>
      <Pressable onPress={() => onToggle(reminder.id)} style={{ padding: 2 }}>
        <View style={{
          width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: "center", justifyContent: "center",
          borderColor: reminder.completed ? colors.accent : colors.border,
          backgroundColor: reminder.completed ? colors.accent : "transparent",
        }}>
          {reminder.completed && <Ionicons name="checkmark" size={12} color="#fff" />}
        </View>
      </Pressable>
      <View style={{ flex: 1 }}>
        <Text style={{
          fontSize: 15, color: reminder.completed ? colors.mutedForeground : colors.foreground,
          textDecorationLine: reminder.completed ? "line-through" : "none",
        }}>{reminder.title}</Text>
        {reminder.time ? <Text style={{ fontSize: 12, marginTop: 3, color: colors.mutedForeground }}>{reminder.time}</Text> : null}
      </View>
      <Pressable onPress={() => onDelete(reminder.id)} hitSlop={8}>
        <Ionicons name="trash-outline" size={16} color={colors.mutedForeground} />
      </Pressable>
    </View>
  );
}

// ─────────────────────────────────────────────
// CHAT SCREEN
// ─────────────────────────────────────────────

function ChatScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { messages, isTyping, addMessage, clearMessages, quickActions } = useJarvis();
  const [inputText, setInputText] = useState("");
  const inputRef = useRef(null);
  const flatListRef = useRef(null);
  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : insets.bottom;

  const handleSend = async () => {
    const text = inputText.trim();
    if (!text) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setInputText("");
    await addMessage(text);
    inputRef.current?.focus();
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={{
        flexDirection: "row", alignItems: "center", justifyContent: "space-between",
        paddingHorizontal: 20, paddingBottom: 12, paddingTop: topPad + 12,
        backgroundColor: colors.background, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border,
      }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: colors.primary }} />
          <View>
            <Text style={{ fontSize: 17, fontWeight: "700", color: colors.foreground }}>Jarvis</Text>
            <Text style={{ fontSize: 12, color: isTyping ? colors.primary : colors.accent }}>
              {isTyping ? "Thinking..." : "Online"}
            </Text>
          </View>
        </View>
        <Pressable onPress={clearMessages} hitSlop={8}>
          <Ionicons name="refresh-outline" size={20} color={colors.mutedForeground} />
        </Pressable>
      </View>

      <FlatList
        ref={flatListRef}
        data={messages}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => <ChatBubble message={item} />}
        ListFooterComponent={isTyping ? <TypingIndicator /> : null}
        ListHeaderComponent={
          <ScrollView horizontal showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}
            style={{ marginTop: 12, marginBottom: 4 }}>
            {quickActions.map((a) => <QuickActionChip key={a.id} action={a} onPress={addMessage} />)}
          </ScrollView>
        }
        contentContainerStyle={{ paddingTop: 4, paddingBottom: 12 }}
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: true })}
        showsVerticalScrollIndicator={false}
      />

      <View style={{
        paddingTop: 10, paddingHorizontal: 16, paddingBottom: bottomPad + 10,
        borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border,
        backgroundColor: colors.background,
      }}>
        <View style={{
          flexDirection: "row", alignItems: "flex-end", borderRadius: 24,
          borderWidth: 1, paddingLeft: 16, paddingRight: 6, paddingVertical: 6, gap: 8,
          backgroundColor: colors.card, borderColor: colors.border,
        }}>
          <TextInput
            ref={inputRef}
            style={{ flex: 1, fontSize: 15, maxHeight: 120, lineHeight: 20, paddingVertical: 4, color: colors.foreground }}
            value={inputText} onChangeText={setInputText}
            placeholder="Message Jarvis..." placeholderTextColor={colors.mutedForeground}
            multiline maxLength={500} onSubmitEditing={handleSend} blurOnSubmit={false}
          />
          <Pressable
            onPress={handleSend}
            style={{
              width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center",
              backgroundColor: inputText.trim() ? colors.primary : colors.muted,
            }}
            disabled={!inputText.trim()}
          >
            <Ionicons name="arrow-up" size={18} color={inputText.trim() ? "#fff" : colors.mutedForeground} />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

// ─────────────────────────────────────────────
// REMINDERS SCREEN
// ─────────────────────────────────────────────

function RemindersScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { reminders, addReminder, toggleReminder, deleteReminder } = useJarvis();
  const [title, setTitle] = useState("");
  const [time, setTime] = useState("");
  const [showForm, setShowForm] = useState(false);
  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : insets.bottom;
  const active = reminders.filter((r) => !r.completed);
  const done = reminders.filter((r) => r.completed);

  const handleAdd = () => {
    if (!title.trim()) { Alert.alert("Required", "Please enter a reminder title."); return; }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    addReminder(title.trim(), time.trim());
    setTitle(""); setTime(""); setShowForm(false);
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={{
        flexDirection: "row", alignItems: "center", justifyContent: "space-between",
        paddingHorizontal: 20, paddingBottom: 12, paddingTop: topPad + 12,
        backgroundColor: colors.background, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border,
      }}>
        <Text style={{ fontSize: 28, fontWeight: "700", color: colors.foreground }}>Reminders</Text>
        <Pressable
          onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setShowForm((v) => !v); }}
          style={{
            width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center",
            backgroundColor: showForm ? colors.muted : colors.primary,
          }}
        >
          <Ionicons name={showForm ? "close" : "add"} size={20} color={showForm ? colors.mutedForeground : "#fff"} />
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 16, paddingBottom: bottomPad + 100 }}
        showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled"
      >
        {showForm && (
          <View style={{
            borderRadius: 16, borderWidth: 1, padding: 16, marginBottom: 20, gap: 10,
            backgroundColor: colors.card, borderColor: colors.border,
          }}>
            <TextInput
              style={{ borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10, fontSize: 15, color: colors.foreground, backgroundColor: colors.secondary }}
              value={title} onChangeText={setTitle} placeholder="Reminder title..." placeholderTextColor={colors.mutedForeground} autoFocus
            />
            <TextInput
              style={{ borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10, fontSize: 15, color: colors.foreground, backgroundColor: colors.secondary }}
              value={time} onChangeText={setTime} placeholder="Time (e.g. 3:00 PM)" placeholderTextColor={colors.mutedForeground}
            />
            <Pressable onPress={handleAdd} style={{ borderRadius: 10, paddingVertical: 12, alignItems: "center", marginTop: 4, backgroundColor: colors.primary }}>
              <Text style={{ color: "#fff", fontSize: 15, fontWeight: "600" }}>Add Reminder</Text>
            </Pressable>
          </View>
        )}

        {active.length === 0 && done.length === 0 && !showForm && (
          <View style={{ alignItems: "center", paddingTop: 80, gap: 10 }}>
            <Ionicons name="notifications-outline" size={48} color={colors.mutedForeground} />
            <Text style={{ fontSize: 18, fontWeight: "600", color: colors.foreground, marginTop: 8 }}>No reminders yet</Text>
            <Text style={{ fontSize: 14, textAlign: "center", color: colors.mutedForeground }}>Tap + to add your first reminder</Text>
          </View>
        )}

        {active.length > 0 && (
          <View style={{ marginBottom: 20 }}>
            <Text style={{ fontSize: 11, letterSpacing: 0.8, marginBottom: 10, fontWeight: "600", color: colors.mutedForeground }}>UPCOMING</Text>
            {active.map((r) => <ReminderCard key={r.id} reminder={r} onToggle={toggleReminder} onDelete={deleteReminder} />)}
          </View>
        )}

        {done.length > 0 && (
          <View style={{ marginBottom: 20 }}>
            <Text style={{ fontSize: 11, letterSpacing: 0.8, marginBottom: 10, fontWeight: "600", color: colors.mutedForeground }}>COMPLETED</Text>
            {done.map((r) => <ReminderCard key={r.id} reminder={r} onToggle={toggleReminder} onDelete={deleteReminder} />)}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

// ─────────────────────────────────────────────
// SETTINGS SCREEN
// ─────────────────────────────────────────────

function SettingRow({ icon, label, subtitle, right, onPress, showChevron }) {
  const colors = useColors();
  return (
    <Pressable onPress={onPress} style={{
      flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingVertical: 13,
      borderBottomWidth: StyleSheet.hairlineWidth, gap: 12,
      backgroundColor: colors.card, borderBottomColor: colors.border,
    }}>
      <View style={{ width: 32, height: 32, borderRadius: 8, alignItems: "center", justifyContent: "center", backgroundColor: colors.secondary }}>
        <Ionicons name={icon} size={18} color={colors.primary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 15, fontWeight: "500", color: colors.foreground }}>{label}</Text>
        {subtitle && <Text style={{ fontSize: 12, marginTop: 2, color: colors.mutedForeground }}>{subtitle}</Text>}
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        {right}
        {showChevron && <Ionicons name="chevron-forward" size={16} color={colors.mutedForeground} />}
      </View>
    </Pressable>
  );
}

function SettingSection({ title, children }) {
  const colors = useColors();
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ fontSize: 11, letterSpacing: 0.8, marginLeft: 4, fontWeight: "600", color: colors.mutedForeground }}>{title}</Text>
      <View style={{ borderRadius: 14, overflow: "hidden", borderWidth: 1, borderColor: colors.border }}>{children}</View>
    </View>
  );
}

function SettingsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === "dark";
  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : insets.bottom;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={{
        paddingHorizontal: 20, paddingBottom: 12, paddingTop: topPad + 12,
        backgroundColor: colors.background, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border,
      }}>
        <Text style={{ fontSize: 28, fontWeight: "700", color: colors.foreground }}>Settings</Text>
      </View>

      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 20, paddingBottom: bottomPad + 100, gap: 24 }} showsVerticalScrollIndicator={false}>
        <View style={{
          flexDirection: "row", alignItems: "center", borderRadius: 16, borderWidth: 1, padding: 16, gap: 14,
          backgroundColor: colors.card, borderColor: colors.border,
        }}>
          <View style={{ width: 52, height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center", backgroundColor: colors.primary }}>
            <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: "#5AC8FA" }} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 17, fontWeight: "700", color: colors.foreground }}>Jarvis AI</Text>
            <Text style={{ fontSize: 13, marginTop: 2, color: colors.mutedForeground }}>Personal Assistant</Text>
          </View>
          <View style={{ borderRadius: 10, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: colors.accent }}>
            <Text style={{ color: "#fff", fontSize: 12, fontWeight: "600" }}>Active</Text>
          </View>
        </View>

        <SettingSection title="ASSISTANT">
          <SettingRow icon="chatbubble-outline" label="Response Style" subtitle="Balanced" showChevron />
          <SettingRow icon="language-outline" label="Language" subtitle="English" showChevron />
          <SettingRow icon="volume-high-outline" label="Voice Feedback"
            right={<Switch value={false} onValueChange={() => {}} trackColor={{ true: colors.primary }} />} />
        </SettingSection>

        <SettingSection title="APPEARANCE">
          <SettingRow icon="moon-outline" label="Dark Mode" subtitle={isDark ? "On" : "Off"}
            right={<Switch value={isDark} onValueChange={() => {}} trackColor={{ true: colors.primary }} />} />
          <SettingRow icon="text-outline" label="Text Size" subtitle="Medium" showChevron />
        </SettingSection>

        <SettingSection title="NOTIFICATIONS">
          <SettingRow icon="notifications-outline" label="Push Notifications"
            right={<Switch value={true} onValueChange={() => {}} trackColor={{ true: colors.primary }} />} />
          <SettingRow icon="alarm-outline" label="Reminder Alerts"
            right={<Switch value={true} onValueChange={() => {}} trackColor={{ true: colors.primary }} />} />
        </SettingSection>

        <SettingSection title="PRIVACY">
          <SettingRow icon="shield-outline" label="Privacy Policy" showChevron />
          <SettingRow icon="document-text-outline" label="Terms of Service" showChevron />
          <SettingRow icon="trash-outline" label="Clear All Data" showChevron />
        </SettingSection>

        <Text style={{ textAlign: "center", fontSize: 12, color: colors.mutedForeground }}>JarvisApp v1.0.0</Text>
      </ScrollView>
    </View>
  );
}

// ─────────────────────────────────────────────
// NAVIGATION & APP ROOT
// ─────────────────────────────────────────────

const Tab = createBottomTabNavigator();

function AppNavigator() {
  const colors = useColors();
  const colorScheme = useColorScheme();
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarStyle: {
          backgroundColor: colorScheme === "dark" ? "#1C1C1E" : "#F2F2F7",
          borderTopColor: colorScheme === "dark" ? "#38383A" : "#C6C6C8",
        },
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.mutedForeground,
        tabBarIcon: ({ focused, color, size }) => {
          let iconName;
          if (route.name === "Chat") iconName = focused ? "chatbubble" : "chatbubble-outline";
          else if (route.name === "Reminders") iconName = focused ? "notifications" : "notifications-outline";
          else if (route.name === "Settings") iconName = focused ? "settings" : "settings-outline";
          return <Ionicons name={iconName} size={size} color={color} />;
        },
      })}
    >
      <Tab.Screen name="Chat" component={ChatScreen} />
      <Tab.Screen name="Reminders" component={RemindersScreen} />
      <Tab.Screen name="Settings" component={SettingsScreen} />
    </Tab.Navigator>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <JarvisProvider>
        <NavigationContainer>
          <AppNavigator />
        </NavigationContainer>
      </JarvisProvider>
    </SafeAreaProvider>
  );
}
