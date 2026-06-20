package com.llmcd.darkchat.controller;

import com.llmcd.darkchat.domain.ChatInput;
import com.llmcd.darkchat.domain.ChatOutput;
import org.apache.tomcat.util.buf.CharChunk;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.SendTo;
import org.springframework.stereotype.Controller;
import org.springframework.web.util.HtmlUtils;

@Controller
public class DarkchatController {

    @MessageMapping("/new-message")
    @SendTo("/topics/darkchat")
    public ChatOutput newMessage(ChatInput input){
        return new ChatOutput(HtmlUtils.htmlEscape(input.user() + ": " + input.message()));
    }

}
